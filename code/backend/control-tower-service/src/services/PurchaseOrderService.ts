import { prisma } from '../lib/prisma.js';
import { cetTimestamp, daysLater } from '../lib/dates.js';
import { HttpError } from '../middleware/errorHandling.js';
import { DelayService } from './DelayService.js';
import { RESTOCK_ACTION, TaskService } from './TaskService.js';
import type { CreatePurchaseOrderInput, PaginationQuery, PurchaseOrderExceptionInput, PurchaseOrderStatusInput } from '../validation/schemas.js';

const HONG_KONG_SERVICE_URL = process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002';
const TIMEOUT_MS = 2000;
// Hong Kong's name in the seed. Only Hong Kong reports exceptions, so those come without an author
const HONG_KONG_ORGANIZATION = 'Hong Kong';
// Hong Kong starts every purchase order at this status
const FIRST_STATUS = 'Confirmed';
// The statuses a purchase order has while it is in Hong Kong; after these DHL has it
const HONG_KONG_STATUSES = [FIRST_STATUS, 'Preparing', 'Ready for pickup'];
// The warehouse ends every purchase order at this status
const RECEIVED_STATUS = 'Received';

const taskService = new TaskService();
const delayService = new DelayService();

export class PurchaseOrderService {
  // Every purchase order with the exceptions Hong Kong reported on it, oldest first (US-020)
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.purchaseOrder.findMany({
      include: { exceptions: { orderBy: { id: 'asc' } } },
      orderBy: { id: 'asc' },
      skip: offset,
      take: limit,
    });
  }

  // One purchase order with its status changes, oldest first
  async getById(id: number) {
    const purchaseOrder = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { statusChanges: { orderBy: { id: 'asc' } }, exceptions: { orderBy: { id: 'asc' } } },
    });
    if (!purchaseOrder) throw new HttpError(404, 'Purchase order not found');
    return purchaseOrder;
  }

  // The Reorder stock flow: save the purchase order, then send it to Hong Kong
  async create({ shortfall, ...input }: CreatePurchaseOrderInput) {
    const purchaseOrder = await prisma.purchaseOrder.create({ data: input });
    await this.addRestockTask(purchaseOrder, shortfall ?? purchaseOrder.quantity);
    return this.send(purchaseOrder);
  }

  async resend(id: number) {
    const purchaseOrder = await this.getById(id);
    if (purchaseOrder.sent) throw new HttpError(409, 'Purchase order was already sent');
    return this.send(purchaseOrder);
  }

  // Hong Kong reports every status change, then DHL while it brings the purchase order to the warehouse,
  // and the warehouse once it has received it
  async changeStatus(id: number, input: PurchaseOrderStatusInput) {
    const purchaseOrder = await this.getById(id);
    this.checkNotReceived(purchaseOrder);
    if (HONG_KONG_STATUSES.includes(input.status)) this.checkInHongKong(purchaseOrder);
    // The author must be an organization the Control Tower knows, e.g. 'Hong Kong'
    const organization = await prisma.organization.findUnique({ where: { name: input.author } });
    if (!organization) {
      throw new HttpError(404, 'Organization not found');
    }
    // Save the change in the history...
    await prisma.purchaseOrderStatusChange.create({
      data: {
        purchaseOrderId: id,
        status: input.status,
        // In CET, whatever time zone it was sent in
        changedAt: cetTimestamp(new Date(input.changedAt)),
        author: input.author,
        delayDays: input.delayDays,
      },
    });
    // ...and keep the latest status and expected arrival on the purchase order
    const expectedArrival = input.expectedArrival === undefined
      ? daysLater(purchaseOrder.expectedArrival, input.delayDays)
      : input.expectedArrival;
    await prisma.purchaseOrder.update({
      where: { id },
      data: { status: input.status, expectedArrival },
    });
    // The order that waits for this stock is later too
    if (input.delayDays > 0) {
      // DHL's statuses say why, e.g. 'Stuck in customs'; Hong Kong's only say how far it is
      const reason = HONG_KONG_STATUSES.includes(input.status) ? null : input.status.toLowerCase();
      await delayService.addFromPurchaseOrder(purchaseOrder, { author: organization.name, reason });
    }
    return this.getById(id);
  }

  // Hong Kong reports an exception
  async addException(id: number, input: PurchaseOrderExceptionInput) {
    const purchaseOrder = await this.getById(id);
    this.checkInHongKong(purchaseOrder);
    // Save the exception...
    await prisma.purchaseOrderException.create({
      data: {
        purchaseOrderId: id,
        type: input.type,
        description: input.description,
        delayDays: input.delayDays,
        reportedAt: input.reportedAt,
      },
    });
    // ...and keep the new expected arrival on the purchase order
    await prisma.purchaseOrder.update({ where: { id }, data: { expectedArrival: input.expectedArrival } });
    // The order that waits for this stock is later too
    if (input.delayDays > 0) {
      const reason = `${input.type}: ${input.description}`;
      await delayService.addFromPurchaseOrder(purchaseOrder, { author: HONG_KONG_ORGANIZATION, reason });
    }
    return this.getById(id);
  }

  // Received is the end: the warehouse has added it to its stock. A later change would make it look
  // as if it is still on its way, and the warehouse could receive it (and add it to its stock) again
  private checkNotReceived(purchaseOrder: { status: string | null }) {
    if (purchaseOrder.status === RECEIVED_STATUS) {
      throw new HttpError(409, 'The warehouse already received this purchase order');
    }
  }

  // Hong Kong is done with it once DHL has it. A later report would replace DHL's status and undo its delays
  private checkInHongKong(purchaseOrder: { status: string | null }) {
    if (purchaseOrder.status !== null && !HONG_KONG_STATUSES.includes(purchaseOrder.status)) {
      throw new HttpError(409, 'This purchase order is not in Hong Kong anymore');
    }
  }

  // Not enough stock for an order: staff get a task with the SKU, how many are short and the order (US-026).
  // Nothing when the purchase order only refills the stock, or is for an order the Control Tower doesn't have
  private async addRestockTask(purchaseOrder: { id: number; sku: string; quantity: number; orderId: number | null }, shortfall: number) {
    const { id, sku, quantity, orderId } = purchaseOrder;
    if (orderId === null || !(await prisma.order.findUnique({ where: { id: orderId } }))) return;
    await taskService.create({
      orderId,
      description: `Not enough stock: ${shortfall} × ${sku} short. PO-${id} (${quantity} pieces) is ordered from Hong Kong`,
      action: RESTOCK_ACTION,
    });
  }

  // Marked sent once Hong Kong has it; when Hong Kong can't be reached it stays "not sent"
  private async send(purchaseOrder: { id: number; sku: string; quantity: number; requestedDate: Date }) {
    try {
      const statusId = await this.getFirstStatusId();
      const res = await fetch(`${HONG_KONG_SERVICE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gfuOrderId: purchaseOrder.id,
          sku: purchaseOrder.sku,
          quantity: purchaseOrder.quantity,
          requestedDate: purchaseOrder.requestedDate.toISOString(),
          statusId: statusId,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // 409: Hong Kong already has it, e.g. an earlier answer got lost on the way back
      if (!res.ok && res.status !== 409) {
        console.warn(`Purchase order ${purchaseOrder.id} was not accepted by Hong Kong: it answered ${res.status}`);
        return purchaseOrder;
      }
    } catch (error) {
      console.warn(`Purchase order ${purchaseOrder.id} could not be sent to Hong Kong at ${HONG_KONG_SERVICE_URL}`, error);
      return purchaseOrder;
    }
    return prisma.purchaseOrder.update({ where: { id: purchaseOrder.id }, data: { sent: true } });
  }

  // Asks Hong Kong which id its first status has
  private async getFirstStatusId() {
    const res = await fetch(`${HONG_KONG_SERVICE_URL}/statuses`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Hong Kong answered ${res.status}`);
    // The answer looks like { data: [{ id: 1, label: 'Confirmed' }, ...] }
    const body = await res.json() as { data: { id: number; label: string }[] };
    const status = body.data.find((s) => s.label === FIRST_STATUS);
    if (!status) throw new Error(`Hong Kong has no '${FIRST_STATUS}' status`);
    return status.id;
  }
}

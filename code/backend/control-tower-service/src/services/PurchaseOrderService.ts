import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreatePurchaseOrderInput, PaginationQuery, PurchaseOrderExceptionInput, PurchaseOrderStatusInput } from '../validation/schemas.js';

const HONG_KONG_SERVICE_URL = process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002';
const TIMEOUT_MS = 2000;
// Hong Kong starts every purchase order at this status
const FIRST_STATUS = 'Confirmed';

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
  async create(input: CreatePurchaseOrderInput) {
    const purchaseOrder = await prisma.purchaseOrder.create({ data: input });
    return this.send(purchaseOrder);
  }

  async resend(id: number) {
    const purchaseOrder = await this.getById(id);
    if (purchaseOrder.sent) throw new HttpError(409, 'Purchase order was already sent');
    return this.send(purchaseOrder);
  }

  // Hong Kong reports every status change
  async changeStatus(id: number, input: PurchaseOrderStatusInput) {
    await this.getById(id);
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
        changedAt: input.changedAt,
        author: input.author,
        delayDays: input.delayDays,
      },
    });
    // ...and keep the latest status and expected arrival on the purchase order
    await prisma.purchaseOrder.update({
      where: { id },
      data: { status: input.status, expectedArrival: input.expectedArrival },
    });
    return this.getById(id);
  }

  // Hong Kong reports an exception
  async addException(id: number, input: PurchaseOrderExceptionInput) {
    await this.getById(id);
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
    return this.getById(id);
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

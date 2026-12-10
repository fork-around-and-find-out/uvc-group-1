import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreatePurchaseOrderInput, PaginationQuery } from '../validation/schemas.js';

const HONG_KONG_SERVICE_URL = process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002';
const TIMEOUT_MS = 2000;
// Hong Kong starts every purchase order at this status
const RECEIVED_STATUS = 'Received';

type PurchaseOrder = Awaited<ReturnType<typeof prisma.purchaseOrder.create>>;

export class PurchaseOrderService {
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.purchaseOrder.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getById(id: number) {
    const purchaseOrder = await prisma.purchaseOrder.findUnique({ where: { id } });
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

  // Marked sent once Hong Kong has it; when Hong Kong can't be reached it stays "not sent"
  private async send(purchaseOrder: PurchaseOrder) {
    try {
      const res = await fetch(`${HONG_KONG_SERVICE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gfuOrderId: purchaseOrder.id,
          sku: purchaseOrder.sku,
          quantity: purchaseOrder.quantity,
          requestedDate: purchaseOrder.requestedDate.toISOString(),
          statusId: await this.getReceivedStatusId(),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // 409: Hong Kong already has it, e.g. an earlier answer got lost on the way back
      if (!res.ok && res.status !== 409) throw new Error(`status ${res.status}`);
    } catch (err) {
      console.warn(`Purchase order ${purchaseOrder.id} could not be sent to Hong Kong at ${HONG_KONG_SERVICE_URL} (${err instanceof Error ? err.message : err})`);
      return purchaseOrder;
    }
    return prisma.purchaseOrder.update({ where: { id: purchaseOrder.id }, data: { sent: true } });
  }

  private async getReceivedStatusId() {
    const res = await fetch(`${HONG_KONG_SERVICE_URL}/statuses`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = await res.json() as { data: { id: number; label: string }[] };
    const status = body.data.find((s) => s.label === RECEIVED_STATUS);
    if (!status) throw new Error(`Hong Kong has no '${RECEIVED_STATUS}' status`);
    return status.id;
  }
}

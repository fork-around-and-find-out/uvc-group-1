import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderStatusInput, UpdateOrderStatusInput } from '../validation/schemas.js';

// Labels of the statuses an order moves through, in this order:
//   placed → payment delayed → processed: the webshop's own statuses, while the order is still at the webshop.
//     'processed' is the last one: reaching it hands the order to the warehouse.
//   in transit → delivered: DHL is bringing the order to the customer.
//   received, issue reported or return requested: the customer responds.
// The team fixed these eight: the seed creates them and they can't be edited, because the order flow finds them by label.
export const ORDER_STATUS = {
  placed: 'placed',
  paymentDelayed: 'payment delayed',
  processed: 'processed',
  inTransit: 'in transit',
  delivered: 'delivered',
  received: 'received',
  issueReported: 'issue reported',
  returnRequested: 'return requested',
} as const;

export type OrderStatusLabel = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

// The statuses in the order an order goes through them; GET /order-statuses lists them in this order
export const ORDER_STATUS_FLOW: OrderStatusLabel[] = Object.values(ORDER_STATUS);

// The webshop's own statuses, in order. The last one hands the order to the next service, the warehouse.
export const WEBSHOP_STATUSES: OrderStatusLabel[] = [ORDER_STATUS.placed, ORDER_STATUS.paymentDelayed, ORDER_STATUS.processed];
export const HANDOVER_STATUS = ORDER_STATUS.processed;

// Labels are compared case-insensitively, so 'Not Received' matches 'not received'
export const hasLabel = (record: { label: string }, ...labels: string[]) =>
  labels.includes(record.label.trim().toLowerCase());

// Position in the flow; statuses added later (POST /order-statuses) come after the flow, by id
const flowIndex = (status: { label: string }) => {
  const index = ORDER_STATUS_FLOW.findIndex((label) => hasLabel(status, label));
  return index === -1 ? ORDER_STATUS_FLOW.length : index;
};

export class OrderStatusService {
  async getAll() {
    const statuses = await prisma.orderStatus.findMany({ orderBy: { id: 'asc' } });
    return statuses.sort((a, b) => flowIndex(a) - flowIndex(b) || a.id - b.id);
  }

  async getById(id: number) {
    const status = await prisma.orderStatus.findUnique({ where: { id } });
    if (!status) throw new HttpError(404, 'Order status not found');
    return status;
  }

  async create(input: CreateOrderStatusInput) {
    await this.checkLabelFree(input.label);
    return prisma.orderStatus.create({ data: input });
  }

  async update(id: number, input: UpdateOrderStatusInput) {
    const status = await this.getById(id);
    if (hasLabel(status, ...ORDER_STATUS_FLOW)) {
      throw new HttpError(409, `The order status "${status.label}" is part of the order flow and can't be changed`);
    }
    if (input.label) await this.checkLabelFree(input.label, id);
    return prisma.orderStatus.update({ where: { id }, data: input });
  }

  // The status with this label; the seed creates all eight order statuses
  async getByLabel(label: OrderStatusLabel) {
    const statuses = await this.getAll();
    const status = statuses.find((candidate) => hasLabel(candidate, label));
    if (!status) throw new Error(`Order status "${label}" is missing from the database; run the seed`);
    return status;
  }

  // The order flow looks statuses up by label, so two statuses can't share one
  private async checkLabelFree(label: string, exceptId?: number) {
    const statuses = await this.getAll();
    if (statuses.some((status) => status.id !== exceptId && hasLabel(status, label.toLowerCase()))) {
      throw new HttpError(409, 'An order status with this label already exists');
    }
  }
}

export const orderStatusService = new OrderStatusService();

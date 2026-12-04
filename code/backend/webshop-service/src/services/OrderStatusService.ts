import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderStatusInput, UpdateOrderStatusInput } from '../validation/schemas.js';

// Labels of the statuses an order moves through: processed → in transit → delivered,
// then received, issue reported or return requested once the customer responds
export const ORDER_STATUS = {
  processed: 'processed',
  inTransit: 'in transit',
  delivered: 'delivered',
  received: 'received',
  issueReported: 'issue reported',
  returnRequested: 'return requested',
} as const;

// The seed only creates the first three statuses; these are created the first time an order needs them
const CUSTOMER_STATUS_DESCRIPTIONS = {
  [ORDER_STATUS.received]: 'Customer confirmed that the order arrived complete and undamaged',
  [ORDER_STATUS.issueReported]: 'Customer reported a problem with the order',
  [ORDER_STATUS.returnRequested]: 'Customer requested a return of the order',
};

// Labels are compared case-insensitively, so 'Not Received' matches 'not received'
export const hasLabel = (record: { label: string }, ...labels: string[]) =>
  labels.includes(record.label.trim().toLowerCase());

export class OrderStatusService {
  async getAll() {
    return prisma.orderStatus.findMany({ orderBy: { id: 'asc' } });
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
    await this.getById(id);
    if (input.label) await this.checkLabelFree(input.label, id);
    return prisma.orderStatus.update({ where: { id }, data: input });
  }

  // The status with this label, created first if no order has needed it yet
  async getOrCreate(label: keyof typeof CUSTOMER_STATUS_DESCRIPTIONS) {
    const statuses = await this.getAll();
    return statuses.find((status) => hasLabel(status, label))
      ?? prisma.orderStatus.create({ data: { label, description: CUSTOMER_STATUS_DESCRIPTIONS[label] } });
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

import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderStatusInput, UpdateOrderStatusInput } from '../validation/schemas.js';

// Labels of the statuses an order moves through: processed → in transit → delivered,
// then received, issue reported or return requested once the customer responds.
// The team fixed these six: the seed creates them and they can't be edited, because the order flow finds them by label.
export const ORDER_STATUS = {
  processed: 'processed',
  inTransit: 'in transit',
  delivered: 'delivered',
  received: 'received',
  issueReported: 'issue reported',
  returnRequested: 'return requested',
} as const;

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
    const status = await this.getById(id);
    if (hasLabel(status, ...Object.values(ORDER_STATUS))) {
      throw new HttpError(409, `The order status "${status.label}" is part of the order flow and can't be changed`);
    }
    if (input.label) await this.checkLabelFree(input.label, id);
    return prisma.orderStatus.update({ where: { id }, data: input });
  }

  // The status with this label; the seed creates all six order statuses
  async getByLabel(label: (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS]) {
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

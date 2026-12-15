import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateTaskInput, UpdateTaskInput, PaginationQuery } from '../validation/schemas.js';

// The action of the task an order gets while it waits for stock (US-026)
export const RESTOCK_ACTION = 'RESTOCK';
// The action of the task an order gets for every delay: staff contact the customer about it (US-024)
export const CONTACT_ACTION = 'CONTACT';
// The warehouse starts an order at this status once all its products are in stock: it doesn't wait for a restock anymore
export const PICKING_STATUS = 'Picking';
// The webshop's status when the customer asks to return an order (FR28): staff handle it as a task (#247)
export const RETURN_REQUESTED_STATUS = 'return requested';
export const RETURN_ACTION = 'RETURN';

export class TaskService {
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.task.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getById(id: number) {
    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) throw new HttpError(404, 'Task not found');
    return task;
  }

  async create(input: CreateTaskInput) {
    await this.ensureOrderExists(input.orderId);
    return prisma.task.create({ data: input });
  }

  async update(id: number, input: UpdateTaskInput) {
    await this.getById(id);
    if (input.orderId !== undefined) await this.ensureOrderExists(input.orderId);
    return prisma.task.update({ where: { id }, data: input });
  }

  // Resolving a task in the Control Tower removes it; the deleted task is sent back
  async delete(id: number) {
    await this.getById(id);
    return prisma.task.delete({ where: { id } });
  }

  // The order has all its stock, so there is nothing left to do; staff may have resolved the tasks already
  async removeRestockTasks(orderId: number) {
    await prisma.task.deleteMany({ where: { orderId, action: RESTOCK_ACTION } });
  }

  // The customer has the order, so there is nobody left to contact about its delays
  async removeDelayTasks(orderId: number) {
    await prisma.task.deleteMany({ where: { orderId, action: CONTACT_ACTION } });
  }

  // The customer wants to return the order: staff arrange the return. One task per order, also if the webshop
  // sends the status change again
  async addReturnTask(orderId: number, note?: string) {
    if (await prisma.task.findFirst({ where: { orderId, action: RETURN_ACTION } })) return;
    await prisma.task.create({
      data: {
        orderId,
        description: `The customer requested a return${note ? `: ${note}` : ''}`,
        action: RETURN_ACTION,
      },
    });
  }

  private async ensureOrderExists(orderId: number) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new HttpError(404, 'Order not found');
  }
}

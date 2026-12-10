import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateTaskInput, UpdateTaskInput, PaginationQuery } from '../validation/schemas.js';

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

  private async ensureOrderExists(orderId: number) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new HttpError(404, 'Order not found');
  }
}

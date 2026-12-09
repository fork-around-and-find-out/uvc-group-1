import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';
import { controlTowerService } from './ControlTowerService.js';

export class OrderService {
  // Get all orders, each with its status
  async getAll(pagination: PaginationQuery) {
    return prisma.order.findMany({
      include: { status: true },
      orderBy: { id: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });
  }

  // Get one order with its status
  async getById(id: number) {
    const order = await prisma.order.findUnique({
      where: { id: id },
      include: { status: true },
    });

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    return order;
  }

  // Create a new order
  async create(input: CreateOrderInput) {
    await this.checkStatusExists(input.statusId);

    return prisma.order.create({
      data: input,
      include: { status: true },
    });
  }

  // Change the status of an order and let the Control Tower know, with any delay
  async changeStatus(id: number, statusId: number, delayDays = 0) {
    const order = await this.getById(id);
    await this.checkStatusExists(statusId);

    const updated = await prisma.order.update({
      where: { id: id },
      data: { statusId: statusId },
      include: { status: true },
    });

    await controlTowerService.sendStatusChange(updated.gfuOrderId, order.status.label, updated.status.label);
    if (delayDays > 0) {
      await controlTowerService.addDelay(updated.gfuOrderId, delayDays);
    }
    return updated;
  }

  // Get all order statuses
  async getStatuses() {
    return prisma.orderStatus.findMany({
      orderBy: { id: 'asc' },
    });
  }

  // Throws a 404 error if the status does not exist
  async checkStatusExists(statusId: number) {
    const status = await prisma.orderStatus.findUnique({
      where: { id: statusId },
    });

    if (!status) {
      throw new HttpError(404, 'Status not found');
    }
  }
}

export const orderService = new OrderService();
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { withLateFlag } from '../lib/late.js';
import { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';

export class OrderService {
  // Get all orders, each with its latest status and whether it is late
  async getAll(pagination: PaginationQuery) {
    const orders = await prisma.order.findMany({
      include: { status: true },
      orderBy: { id: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });

    return orders.map((order) => withLateFlag(order));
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

    return withLateFlag(order);
  }

  // Create a new order
  async create(input: CreateOrderInput) {
    const existingOrder = await prisma.order.findUnique({
      where: { gfuOrderId: input.gfuOrderId },
    });

    if (existingOrder) {
      throw new HttpError(409, 'An order with this GFU order id already exists');
    }

    await this.checkStatusExists(input.statusId);

    const order = await prisma.order.create({
      data: input,
      include: { status: true },
    });

    return withLateFlag(order);
  }

  // Change the status of an order
  async changeStatus(id: number, statusId: number) {
    await this.getById(id);
    await this.checkStatusExists(statusId);

    const order = await prisma.order.update({
      where: { id: id },
      data: { statusId: statusId },
      include: { status: true },
    });

    return withLateFlag(order);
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

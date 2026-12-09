import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery, ReportDelayInput } from '../validation/schema.js';

// Every order is returned with its full status (orderStatus), not just the status id
const withStatus = { orderStatus: true } as const;

// Calendar days in UTC, so the time of day stays the same
const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

export class OrderService {
  // --- Orders ---

  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }, { route, printzOrderId }: OrderFilterQuery = {}) {
    return prisma.order.findMany({
      where: { route, printzOrderId },
      include: withStatus,
      orderBy: { id: 'asc' },
      skip: offset,
      take: limit,
    });
  }

  async getOrderById(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: withStatus });
    if (!order) throw new HttpError(404, 'Order not found');
    return order;
  }

  // New orders start at the initial status: the one with the lowest id ('received' in the seed)
  async createOrder(input: CreateOrderInput) {
    const initialStatus = await prisma.status.findFirst({ orderBy: { id: 'asc' } });
    if (!initialStatus) throw new HttpError(409, 'No statuses exist yet, so the order cannot be created');
    return prisma.order.create({
      data: { ...input, statusId: initialStatus.id },
      include: withStatus,
    });
  }

  // A delay pushes the expected delivery date back by the reported days (new date = previous date + delay)
  async reportDelay(id: number, { delayDays, reason }: ReportDelayInput) {
    const order = await this.getOrderById(id);
    if (!order.expectedDeliveryDate) {
      throw new HttpError(409, 'The order has no expected delivery date yet, so a delay cannot be added to it');
    }
    return prisma.order.update({
      where: { id },
      data: {
        expectedDeliveryDate: addDays(order.expectedDeliveryDate, delayDays),
        reportedDelayDays: { increment: delayDays },
        delayReason: reason ?? null,
      },
      include: withStatus,
    });
  }

  async changeOrderStatus(id: number, statusId: number) {
    await this.getOrderById(id);
    await this.getStatusById(statusId);
    return prisma.order.update({ where: { id }, data: { statusId }, include: withStatus });
  }

  // --- Statuses ---

  async getAllStatuses() {
    return prisma.status.findMany({ orderBy: { id: 'asc' } });
  }

  async getStatusById(id: number) {
    const status = await prisma.status.findUnique({ where: { id } });
    if (!status) throw new HttpError(404, 'Status not found');
    return status;
  }
}

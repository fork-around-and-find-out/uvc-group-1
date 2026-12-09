import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { PICKED_UP_STATUS_LABEL, withExpectedDelivery } from '../lib/expectedDelivery.js';
import { controlTowerService } from './ControlTowerService.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schema.js';

// Every order is returned with its full status (orderStatus), not just the status id
const withStatus = { orderStatus: true } as const;

export class OrderService {
  // --- Orders ---

  // Every order also gets its expectedDeliveryDate, calculated from the pickup date
  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }, { route, gfuOrderId }: OrderFilterQuery = {}) {
    const orders = await prisma.order.findMany({
      where: { route, gfuOrderId },
      include: withStatus,
      orderBy: { id: 'asc' },
      skip: offset,
      take: limit,
    });
    return orders.map(withExpectedDelivery);
  }

  async getOrderById(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: withStatus });
    if (!order) throw new HttpError(404, 'Order not found');
    return withExpectedDelivery(order);
  }

  // New orders start at the initial status: the one with the lowest id ('received' in the seed)
  async createOrder(input: CreateOrderInput) {
    const initialStatus = await prisma.status.findFirst({ orderBy: { id: 'asc' } });
    if (!initialStatus) throw new HttpError(409, 'No statuses exist yet, so the order cannot be created');
    const order = await prisma.order.create({
      data: { ...input, statusId: initialStatus.id },
      include: withStatus,
    });
    return withExpectedDelivery(order);
  }

  // A delay is a status change too (to 'delayed'). The first move to 'shipped' sets the pickup date.
  // Every change is also sent to the Control Tower, with DHL as the author.
  async changeOrderStatus(id: number, statusId: number) {
    const order = await this.getOrderById(id);
    const status = await this.getStatusById(statusId);
    const pickedUpNow = status.label === PICKED_UP_STATUS_LABEL && !order.pickupDate;
    const updated = await prisma.order.update({
      where: { id },
      data: { statusId, ...(pickedUpNow && { pickupDate: new Date() }) },
      include: withStatus,
    });
    await controlTowerService.reportStatusChange(order.gfuOrderId, order.orderStatus.label, status.label);
    return withExpectedDelivery(updated);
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

import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { controlTowerService } from './ControlTowerService.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schemas.js';

// Every order is returned with its full status, not just the statusId
const withStatus = { status: true } as const;

const withCustomerOrderLink = <T extends { gfuOrderId: number }>(order: T) => ({
  ...order,
  customerOrderUrl: `/webshop/orders/${order.gfuOrderId}`,
});

export class OrderService {
  // --- Orders ---

  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }, { gfuOrderId }: OrderFilterQuery = {}) {
    const orders = await prisma.printzOrder.findMany({
      where: { gfuOrderId },
      include: withStatus,
      orderBy: { id: 'asc' },
      skip: offset,
      take: limit,
    });
    return orders.map(withCustomerOrderLink);
  }

  async getOrderById(id: number) {
    const order = await prisma.printzOrder.findUnique({ where: { id }, include: withStatus });
    if (!order) throw new HttpError(404, 'Order not found');
    return withCustomerOrderLink(order);
  }

  // New orders start at the initial status: the one with the lowest id ('Received' in the seed)
  async createOrder(input: CreateOrderInput) {
    const initialStatus = await prisma.printzStatus.findFirst({ orderBy: { id: 'asc' } });
    if (!initialStatus) throw new HttpError(409, 'No statuses exist yet, so the order cannot be created');
    const order = await prisma.printzOrder.create({
      data: { gfuOrderId: input.gfuOrderId, sku: input.sku, statusId: initialStatus.id },
      include: withStatus,
    });
    return withCustomerOrderLink(order);
  }

  // Every change is also sent to the Control Tower, with PRINTZ as the author
  async changeOrderStatus(id: number, statusId: number) {
    const order = await this.getOrderById(id);
    const status = await this.getStatusById(statusId);
    const updated = await prisma.printzOrder.update({ where: { id }, data: { statusId }, include: withStatus });
    await controlTowerService.reportStatusChange(order.gfuOrderId, order.status.label, status.label);
    return withCustomerOrderLink(updated);
  }

  // --- Statuses ---

  async getAllStatuses() {
    return prisma.printzStatus.findMany({ orderBy: { id: 'asc' } });
  }

  async getStatusById(id: number) {
    const status = await prisma.printzStatus.findUnique({ where: { id } });
    if (!status) throw new HttpError(404, 'Status not found');
    return status;
  }
}

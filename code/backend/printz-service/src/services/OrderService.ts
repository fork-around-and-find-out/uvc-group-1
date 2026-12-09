import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schemas.js';

// Every order is returned with its full status, not just the statusId
const withStatus = { status: true } as const;

// US-012: every production order links to its customer order in the webshop (through the API gateway),
// so it can be traced from the customer to PRINTZ and back
const withCustomerOrderLink = <T extends { gfuOrderId: number }>(order: T) => ({
  ...order,
  customerOrderUrl: `/webshop/orders/${order.gfuOrderId}`,
});

export class OrderService {
  // --- Orders ---

  // ?gfuOrderId= gives only the production orders of that customer order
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

  async changeOrderStatus(id: number, statusId: number) {
    await this.getOrderById(id);
    await this.getStatusById(statusId);
    const order = await prisma.printzOrder.update({ where: { id }, data: { statusId }, include: withStatus });
    return withCustomerOrderLink(order);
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

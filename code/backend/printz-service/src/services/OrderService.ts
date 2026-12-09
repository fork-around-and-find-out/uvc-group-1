import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';
import { shipmentService } from './ShipmentService.js';

// Every order is returned with its full status, not just the statusId
const withStatus = { status: true } as const;

export class OrderService {
  // --- Orders ---

  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.printzOrder.findMany({ include: withStatus, orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getOrderById(id: number) {
    const order = await prisma.printzOrder.findUnique({ where: { id }, include: withStatus });
    if (!order) throw new HttpError(404, 'Order not found');
    return order;
  }

  // The order with the blank items on their way to it, so a delay reported by DHL shows on the production order.
  // incomingShipments is null when the DHL service can't be reached.
  async getOrderWithIncomingShipments(id: number) {
    const order = await this.getOrderById(id);
    return { ...order, incomingShipments: await shipmentService.getIncomingShipmentsForOrder(id) };
  }

  // New orders start at the initial status: the one with the lowest id ('Received' in the seed)
  async createOrder(input: CreateOrderInput) {
    const initialStatus = await prisma.printzStatus.findFirst({ orderBy: { id: 'asc' } });
    if (!initialStatus) throw new HttpError(409, 'No statuses exist yet, so the order cannot be created');
    return prisma.printzOrder.create({
      data: { gfuOrderId: input.gfuOrderId, statusId: initialStatus.id },
      include: withStatus,
    });
  }

  async changeOrderStatus(id: number, statusId: number) {
    await this.getOrderById(id);
    await this.getStatusById(statusId);
    return prisma.printzOrder.update({ where: { id }, data: { statusId }, include: withStatus });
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

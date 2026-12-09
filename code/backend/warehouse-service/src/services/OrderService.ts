import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';

// The Control Tower keeps the history of every order, the warehouse sends it its status changes
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const WAREHOUSE_ORGANIZATION = 'Warehouse';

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

    await this.sendStatusChange(updated.gfuOrderId, order.status.label, updated.status.label);
    if (delayDays > 0) {
      await this.addDelay(updated.gfuOrderId, delayDays);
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

  // Only logs a warning when it fails, so the warehouse keeps working without the Control Tower
  private async sendStatusChange(gfuOrderId: number, lastStatus: string, newStatus: string) {
    try {
      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: gfuOrderId, author: WAREHOUSE_ORGANIZATION, lastStatus, newStatus }),
      });
      if (!res.ok) {
        console.warn(`Control Tower rejected the status change of order ${gfuOrderId} (${res.status})`);
      }
    } catch {
      console.warn(`Could not reach the Control Tower at ${CONTROL_TOWER_SERVICE_URL}`);
    }
  }

  // Adds the delay to the order's expected delivery date in the Control Tower
  private async addDelay(gfuOrderId: number, delayDays: number) {
    try {
      const orderRes = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${gfuOrderId}`);
      if (!orderRes.ok) {
        console.warn(`Control Tower could not find order ${gfuOrderId} to add the delay to (${orderRes.status})`);
        return;
      }

      const body = await orderRes.json() as { data: { estimatedDeliveryTime: string } };
      const deliveryDate = new Date(body.data.estimatedDeliveryTime);
      deliveryDate.setDate(deliveryDate.getDate() + delayDays);

      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${gfuOrderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estimatedDeliveryTime: deliveryDate.toISOString() }),
      });
      if (!res.ok) {
        console.warn(`Control Tower rejected the delay of order ${gfuOrderId} (${res.status})`);
      }
    } catch {
      console.warn(`Could not reach the Control Tower at ${CONTROL_TOWER_SERVICE_URL}`);
    }
  }
}

export const orderService = new OrderService();
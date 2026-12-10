import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schema.js';
import type { Status } from '../generated/prisma/client.js';

// Every order is returned with its full status (orderStatus), not just the status id
const withStatus = { orderStatus: true } as const;

// The Control Tower keeps the history of every order; DHL sends it each of its status changes
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const REQUEST_TIMEOUT_MS = 5000;
// The author is the organization's name exactly as the Control Tower seed has it (case-sensitive)
const DHL_ORGANIZATION = 'DHL';
// The status before an order's first status, as in the Control Tower seed
const NO_STATUS = 'NONE';

export class OrderService {
  // --- Orders ---

  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }, { gfuOrderId }: OrderFilterQuery = {}) {
    return prisma.order.findMany({ where: { gfuOrderId }, include: withStatus, orderBy: { id: 'asc' }, skip: offset, take: limit });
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
    const order = await prisma.order.create({
      data: { ...input, statusId: initialStatus.id },
      include: withStatus,
    });
    await this.notifyControlTower(order.gfuOrderId, NO_STATUS, order.orderStatus);
    return order;
  }

  async changeOrderStatus(id: number, statusId: number) {
    const order = await this.getOrderById(id);
    await this.getStatusById(statusId);
    const updated = await prisma.order.update({ where: { id }, data: { statusId }, include: withStatus });
    await this.notifyControlTower(updated.gfuOrderId, order.orderStatus.label, updated.orderStatus);
    return updated;
  }

  // Sends the status change to the Control Tower, which also adds any delay to the expected delivery.
  // The order id there is the GFU order id. The change is already saved in DHL, so a Control Tower
  // that is down or doesn't know the order is logged instead of failing the request.
  private async notifyControlTower(gfuOrderId: number, lastStatus: string, newStatus: Status) {
    try {
      const response = await fetch(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: gfuOrderId,
          author: DHL_ORGANIZATION,
          lastStatus,
          newStatus: newStatus.label,
          ...(newStatus.delayDays > 0 && { delayDays: newStatus.delayDays }),
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => undefined)) as { error?: { message?: string } } | undefined;
        throw new Error(`Control Tower rejected it (${response.status}): ${body?.error?.message ?? 'no message'}`);
      }
    } catch (error) {
      console.error(`Status change of order ${gfuOrderId} was saved, but not sent to the Control Tower:`, error);
    }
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

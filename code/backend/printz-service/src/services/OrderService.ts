import { prisma } from '../lib/prisma.js';
import { toCet } from '../lib/cet.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { PrintzStatus } from '../generated/prisma/client.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schemas.js';

// Every order is returned with its full status, not just the statusId
const withStatus = { status: true } as const;

const withCustomerOrderLink = <T extends { gfuOrderId: number }>(order: T) => ({
  ...order,
  customerOrderUrl: `/webshop/orders/${order.gfuOrderId}`,
});

// The Control Tower keeps the history of every GIFTS-4-U order; PRINTZ sends it each of its status changes
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// DHL brings a finished order from PRINTZ to the customer
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
const REQUEST_TIMEOUT_MS = 5000;

// The author is PRINTZ's name exactly as the Control Tower seed has it (case-sensitive)
export const PRINTZ_ORGANIZATION = 'PRINTZ';
// The last status of PRINTZ: the order is finished and DHL can pick it up
export const READY_FOR_PICKUP_STATUS = 'Ready for Pickup';
export const DHL_ROUTE = 'PRINTZ - customer';

// DHL needs a weight and dimensions; PRINTZ does not track them, so they are made up (as the warehouse does)
const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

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

  // Only one of PRINTZ's own statuses can be chosen. The change is stored with its time and sent to the
  // Control Tower; once the order is ready for pickup, DHL is booked to bring it to the customer.
  async changeOrderStatus(id: number, statusId: number) {
    const order = await this.getOrderById(id);
    const newStatus = await this.getStatusById(statusId);
    if (newStatus.id === order.statusId) {
      throw new HttpError(409, `The order is already '${newStatus.label}'`);
    }

    const [updated] = await prisma.$transaction([
      prisma.printzOrder.update({ where: { id }, data: { statusId }, include: withStatus }),
      prisma.printzStatusChange.create({
        data: { orderId: id, lastStatus: order.status.label, newStatus: newStatus.label },
      }),
    ]);

    await this.notifyControlTower(updated.gfuOrderId, order.status.label, newStatus);
    if (newStatus.label === READY_FOR_PICKUP_STATUS) {
      await this.bookDhlWhenAllReady(updated.gfuOrderId);
    }
    return withCustomerOrderLink(updated);
  }

  // The status history of an order, oldest first, with the times in CET
  async getStatusChanges(orderId: number) {
    await this.getOrderById(orderId);
    const changes = await prisma.printzStatusChange.findMany({ where: { orderId }, orderBy: { id: 'asc' } });
    return changes.map((change) => ({ ...change, changedAt: toCet(change.changedAt) }));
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

  // --- Other services ---
  // The change is already saved in PRINTZ, so a service that is down or doesn't know the order
  // is logged instead of failing the request.

  // The order id in the Control Tower is the GFU order id. The Control Tower adds any delay to the
  // expected delivery time itself.
  private async notifyControlTower(gfuOrderId: number, lastStatus: string, newStatus: PrintzStatus) {
    try {
      await this.postJson(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
        orderId: gfuOrderId,
        author: PRINTZ_ORGANIZATION,
        lastStatus,
        newStatus: newStatus.label,
        ...(newStatus.delay > 0 && { delayDays: newStatus.delay }),
      });
    } catch (error) {
      console.error(`Status change of order ${gfuOrderId} was saved, but not sent to the Control Tower:`, error);
    }
  }

  // PRINTZ has one order per product of a GFU order, but DHL ships the GFU order as one parcel:
  // it is booked once the last of them is ready for pickup.
  private async bookDhlWhenAllReady(gfuOrderId: number) {
    const notReady = await prisma.printzOrder.count({
      where: { gfuOrderId, status: { label: { not: READY_FOR_PICKUP_STATUS } } },
    });
    if (notReady > 0) return;

    try {
      await this.postJson(`${DHL_SERVICE_URL}/orders`, {
        gfuOrderId,
        route: DHL_ROUTE,
        weightGrams: randomInt(100, 5000),
        heightMillimeters: randomInt(50, 1000),
        widthMillimeters: randomInt(50, 1000),
        depthMillimeters: randomInt(50, 1000),
      });
    } catch (error) {
      console.error(`Order ${gfuOrderId} is ready for pickup, but DHL could not be booked:`, error);
    }
  }

  // Every service answers { meta, data } on success and { meta, error: { message } } on failure
  private async postJson(url: string, body: unknown) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => undefined)) as { error?: { message?: string } } | undefined;
      throw new Error(`POST ${url} failed (${response.status}): ${json?.error?.message ?? 'no message'}`);
    }
  }
}

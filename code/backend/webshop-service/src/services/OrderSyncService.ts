// Brings orders up to date with what the other services know, every time the webshop reads them. The other
// services never tell the webshop anything: the webshop asks them.
// - DHL: whether the order is in transit or delivered (ShipmentService).
// - The Control Tower: the expected delivery, with every delay the other services reported to it (DHL, PRINTZ,
//   the warehouse). The webshop's own delays (payment delayed, PATCH /orders/:id) reach the Control Tower too.
// - For the customer's own pages (My orders, an order's page) also the Control Tower's latest status and the
//   reported delays (US-042), including those on the purchase orders that restock the order's products.
import { prisma } from '../lib/prisma.js';
import { ORDER_STATUS, hasLabel } from './OrderStatusService.js';
import {
  type ControlTowerDate,
  type ControlTowerHistory,
  type ReportedDelay,
  HONG_KONG_ORGANIZATION,
  orderTrackingService,
} from './OrderTrackingService.js';
import { type FollowedOrder, shipmentService } from './ShipmentService.js';

// Until it is delivered, an order's expected delivery can still move
const ON_ITS_WAY = [ORDER_STATUS.placed, ORDER_STATUS.paymentDelayed, ORDER_STATUS.processed, ORDER_STATUS.inTransit];

// The Control Tower's clock can be a little behind the webshop's
const CLOCK_DIFFERENCE_MS = 2_000;

const DAY_MS = 24 * 60 * 60 * 1000;

const totalDays = (delays: ReportedDelay[]) => delays.reduce((sum, { days }) => sum + days, 0);

export interface SyncedOrder extends FollowedOrder {
  customerId: number;
  estimatedDelivery: Date | null;
}

export interface TrackedOrder extends SyncedOrder {
  createdAt: Date;
}

// What My orders and an order's page show from the Control Tower (US-042)
export interface OrderTracking {
  // The latest status change, by the webshop, the warehouse, DHL or PRINTZ; null when the Control Tower has none
  latest: { status: string; organization: string; changedAt: Date } | null;
  // Every delay reported on the order, and Hong Kong's and DHL's on its restocking
  delays: ReportedDelay[];
}

export class OrderSyncService {
  // DHL and the Control Tower are asked at the same time, each once for all the orders.
  // When either can't be reached, the orders keep what the webshop has.
  async bringUpToDate<T extends SyncedOrder>(orders: T[]): Promise<T[]> {
    const [followed, dates] = await Promise.all([
      shipmentService.follow(orders),
      orderTrackingService.getExpectedDeliveries(this.onItsWay(orders)),
    ]);
    return Promise.all(followed.map((order) => this.followExpectedDelivery(order, dates.get(order.id))));
  }

  // The same, plus each order's tracking from the Control Tower: its latest status, with when, and the reported
  // delays. A delay Hong Kong or DHL reported on a purchase order for one of the order's products moves the order's
  // expected delivery as well. tracking is null when the Control Tower can't be reached.
  async withTracking<T extends TrackedOrder>(orders: T[]): Promise<(T & { tracking: OrderTracking | null })[]> {
    const [followed, dates, history] = await Promise.all([
      shipmentService.follow(orders),
      orderTrackingService.getExpectedDeliveries(this.onItsWay(orders)),
      orderTrackingService.getHistory(),
    ]);
    const restockDelays = history ? await this.restockDelays(followed, history) : new Map<number, ReportedDelay[]>();

    return Promise.all(followed.map(async (order) => {
      const restock = restockDelays.get(order.id) ?? [];
      const date = dates.get(order.id);
      const delayed = date && { ...date, estimatedDelivery: new Date(date.estimatedDelivery.getTime() + totalDays(restock) * DAY_MS) };
      const synced = await this.followExpectedDelivery(order, delayed);
      return { ...synced, tracking: history ? this.trackingOf(order.id, history, restock) : null };
    }));
  }

  private onItsWay(orders: SyncedOrder[]) {
    return orders.filter((order) => hasLabel(order.status, ...ON_ITS_WAY)).map((order) => order.id);
  }

  // The Control Tower only ever moves an expected delivery later (a delay), so the later of the two dates is the
  // order's expected delivery: a delay the Control Tower missed while it was down isn't undone. Its order must be for
  // the same customer, so an order the Control Tower kept from before the webshop was seeded again is left alone.
  private async followExpectedDelivery<T extends SyncedOrder>(order: T, fromControlTower: ControlTowerDate | undefined): Promise<T> {
    if (!fromControlTower || fromControlTower.customer !== order.customerId) return order;
    if (!hasLabel(order.status, ...ON_ITS_WAY)) return order;
    const { estimatedDelivery } = fromControlTower;
    if (order.estimatedDelivery && order.estimatedDelivery >= estimatedDelivery) return order;

    const { updatedAt } = await prisma.order.update({
      where: { id: order.id },
      data: { estimatedDelivery },
      select: { updatedAt: true },
    });
    return { ...order, estimatedDelivery, updatedAt };
  }

  // The latest status leaves out Hong Kong, whose status changes are about its purchase orders (the Control Tower's
  // seed has one on a customer order). The Control Tower's delays from Hong Kong are left out for the same reason:
  // Hong Kong's delay is the one on the order's purchase orders.
  private trackingOf(orderId: number, history: ControlTowerHistory, restock: ReportedDelay[]): OrderTracking {
    const changes = (history.statusChanges.get(orderId) ?? []).filter(({ organization }) => organization !== HONG_KONG_ORGANIZATION);
    const last = changes.at(-1);
    const delays = (history.delays.get(orderId) ?? []).filter(({ organization }) => organization !== HONG_KONG_ORGANIZATION);
    return {
      latest: last ? { status: last.newStatus, organization: last.organization, changedAt: last.changedAt } : null,
      delays: [...delays, ...restock],
    };
  }

  // The delays in the restocking of each of these orders, by Hong Kong and by DHL. The warehouse puts the order's id on the purchase
  // orders for the products it had too few of (US-003), not on the ones that only refill its stock.
  // The Control Tower keeps its purchase orders when the webshop is seeded again, so one from before the order was
  // placed is for an older order with the same id.
  // An order waits for its slowest restock, so it gets the longest delay of its purchase orders.
  private async restockDelays(orders: TrackedOrder[], history: ControlTowerHistory): Promise<Map<number, ReportedDelay[]>> {
    const placedAt = new Map(orders.map(({ id, createdAt }) => [id, createdAt.getTime()]));
    const links = history.purchaseOrders.flatMap(({ id, orderId, requestedDate }) => {
      const placed = orderId === null ? undefined : placedAt.get(orderId);
      if (orderId === null || placed === undefined || requestedDate.getTime() < placed - CLOCK_DIFFERENCE_MS) return [];
      return [{ orderId, purchaseOrderId: id }];
    });

    const longest = new Map<number, ReportedDelay[]>();
    const delays = await Promise.all(links.map(({ purchaseOrderId }) => orderTrackingService.getPurchaseOrderDelays(purchaseOrderId)));
    links.forEach(({ orderId }, index) => {
      const reported = delays[index] ?? [];
      if (totalDays(reported) > totalDays(longest.get(orderId) ?? [])) longest.set(orderId, reported);
    });
    return longest;
  }
}

export const orderSyncService = new OrderSyncService();

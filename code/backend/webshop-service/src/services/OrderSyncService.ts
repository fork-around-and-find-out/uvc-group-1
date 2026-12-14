// Brings orders up to date with what the other services know, every time the webshop reads them and every
// SYNC_INTERVAL_MS in between. The other services never tell the webshop anything: the webshop asks them.
// - DHL: whether the order is in transit or delivered (ShipmentService).
// - The Control Tower: the expected delivery, with every delay the other services reported to it (DHL, PRINTZ,
//   the warehouse, and Hong Kong on the stock an order waits for). The customer gets an email when it moves later.
//   The webshop's own delays (payment delayed, PATCH /orders/:id) reach the Control Tower too.
// - For the customer's own pages (My orders, an order's page) also the Control Tower's latest status and the
//   reported delays (US-042).
import { type ReportedDelay, delayText, delaysBehind } from '../lib/delays.js';
import { prisma } from '../lib/prisma.js';
import { formatDate } from './DeliveryService.js';
import { notificationService } from './NotificationService.js';
import { ORDER_STATUS, hasLabel } from './OrderStatusService.js';
import {
  type ControlTowerDate,
  type ControlTowerHistory,
  HONG_KONG_ORGANIZATION,
  WEBSHOP_ORGANIZATION,
  orderTrackingService,
} from './OrderTrackingService.js';
import { type FollowedOrder, shipmentService } from './ShipmentService.js';

// Until it is delivered, an order's expected delivery can still move
const ON_ITS_WAY = [ORDER_STATUS.placed, ORDER_STATUS.paymentDelayed, ORDER_STATUS.processed, ORDER_STATUS.inTransit];

// So a customer gets the email about a delay within half a minute, also when nobody opens the order
const SYNC_INTERVAL_MS = 30_000;

// The Control Tower's clock can be a little behind the webshop's
const CLOCK_DIFFERENCE_MS = 2_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SyncedOrder extends FollowedOrder {
  customerId: number;
  createdAt: Date;
  estimatedDelivery: Date | null;
}

// What My orders and an order's page show from the Control Tower (US-042)
export interface OrderTracking {
  // The latest status change, by the webshop, the warehouse, DHL or PRINTZ; null when the Control Tower has none
  latest: { status: string; organization: string; changedAt: Date } | null;
  // Every delay reported on the order, oldest first, also Hong Kong's and DHL's on the stock it waited for
  delays: ReportedDelay[];
}

export class OrderSyncService {
  // Called once, when the server starts
  start() {
    setInterval(() => {
      this.bringAllUpToDate().catch((err) => console.error('The orders could not be brought up to date:', err));
    }, SYNC_INTERVAL_MS);
  }

  private async bringAllUpToDate() {
    const orders = await prisma.order.findMany({ where: { status: { label: { in: ON_ITS_WAY } } }, include: { status: true } });
    await this.bringUpToDate(orders);
  }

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
  // delays. tracking is null when the Control Tower can't be reached.
  async withTracking<T extends SyncedOrder>(orders: T[]): Promise<(T & { tracking: OrderTracking | null })[]> {
    const [synced, history] = await Promise.all([this.bringUpToDate(orders), orderTrackingService.getHistory()]);
    return synced.map((order) => ({ ...order, tracking: history && this.trackingOf(order, history) }));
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
    const previous = order.estimatedDelivery;
    if (previous && previous >= estimatedDelivery) return order;

    // Read before the date is saved: without the reasons there can't be an email yet, so the date waits for the next time
    const delays = await orderTrackingService.getDelays();
    if (!delays) return order;

    // Only if the order still has the date it was read with, so two pages that are opened at the same moment
    // don't both send the email
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, estimatedDelivery: previous },
      data: { estimatedDelivery },
    });
    if (count === 1 && previous) await this.emailDelay(order, this.delaysOf(order, delays), previous, estimatedDelivery);

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { estimatedDelivery: true, updatedAt: true },
    });
    return { ...order, ...saved };
  }

  // FR21: one email per change of date, with the reason. The webshop emails about its own delays itself, when it
  // moves the date (OrderService). No email when no delay moved the date, or when it is still on the same day.
  private async emailDelay(order: SyncedOrder, delays: ReportedDelay[], previous: Date, next: Date) {
    if (formatDate(previous) === formatDate(next)) return;
    const daysMoved = Math.ceil((next.getTime() - previous.getTime()) / DAY_MS);
    const reasons = delaysBehind(delays.filter(({ organization }) => organization !== WEBSHOP_ORGANIZATION), daysMoved);
    if (reasons.length === 0) return;

    const { customer, customerType, status } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { customer: true, status: true },
    });
    const reason = reasons.map(delayText).join('; ');
    await notificationService.sendDelay(customer, order.id, reason, next, previous);

    // A B2B order is priority, so GIFTS-4-U's staff hear about its delay by email too (US-026, NFR1)
    if (customerType === 'B2B') {
      await notificationService.sendPriorityDelay({ id: order.id, status: status.label, customer }, reason, daysMoved, next, previous);
    }
  }

  // The Control Tower keeps its delays when the webshop is seeded again, so one from before the order was placed is
  // for an older order with the same id
  private delaysOf(order: SyncedOrder, delays: Map<number, ReportedDelay[]>) {
    const placedAt = order.createdAt.getTime() - CLOCK_DIFFERENCE_MS;
    return (delays.get(order.id) ?? []).filter(({ reportedAt }) => reportedAt.getTime() >= placedAt);
  }

  // The latest status leaves out Hong Kong, whose status changes are about its purchase orders (the Control Tower's
  // seed has one on a customer order)
  private trackingOf(order: SyncedOrder, history: ControlTowerHistory): OrderTracking {
    const changes = (history.statusChanges.get(order.id) ?? []).filter(({ organization }) => organization !== HONG_KONG_ORGANIZATION);
    const last = changes.at(-1);
    return {
      latest: last ? { status: last.newStatus, organization: last.organization, changedAt: last.changedAt } : null,
      delays: this.delaysOf(order, history.delays),
    };
  }
}

export const orderSyncService = new OrderSyncService();

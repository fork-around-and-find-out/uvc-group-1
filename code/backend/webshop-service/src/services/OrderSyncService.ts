// Brings orders up to date with what the other services know, every time the webshop reads them. The other
// services never tell the webshop anything: the webshop asks them.
// - DHL: whether the order is in transit or delivered (ShipmentService).
// - The Control Tower: the expected delivery, with every delay the other services reported to it (DHL, PRINTZ,
//   the warehouse). The webshop's own delays (payment delayed, PATCH /orders/:id) reach the Control Tower too.
// - For the customer's own pages (My orders, an order's page) also the Control Tower's latest status and the
//   reported delays (US-042), including Hong Kong's on the purchase orders that restock the order's products.
import { prisma } from '../lib/prisma.js';
import { HANDOVER_STATUS, ORDER_STATUS, hasLabel } from './OrderStatusService.js';
import {
  type ControlTowerDate,
  type ControlTowerHistory,
  type ReportedDelay,
  WEBSHOP_ORGANIZATION,
  orderTrackingService,
} from './OrderTrackingService.js';
import { type FollowedOrder, shipmentService } from './ShipmentService.js';

// Until it is delivered, an order's expected delivery can still move
const ON_ITS_WAY = [ORDER_STATUS.placed, ORDER_STATUS.paymentDelayed, ORDER_STATUS.processed, ORDER_STATUS.inTransit];

// Hong Kong's name in the Control Tower. Its updates are on purchase orders, not on customer orders, so they only
// show as a delay of the orders they restock, never as a status (US-042).
export const HONG_KONG_ORGANIZATION = 'Hong Kong';

// The warehouse orders a short part from Hong Kong (through the Control Tower) while it takes the order in, so the
// purchase order is requested right after the webshop reported the hand-over. The warehouse answers within 15 seconds.
const PURCHASE_ORDER_WINDOW_MS = { before: 2_000, after: 30_000 };

const isHandover = ({ organization, newStatus }: { organization: string; newStatus: string }) =>
  organization === WEBSHOP_ORGANIZATION && hasLabel({ label: newStatus }, HANDOVER_STATUS);

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SyncedOrder extends FollowedOrder {
  customerId: number;
  estimatedDelivery: Date | null;
}

export interface TrackedOrder extends SyncedOrder {
  orderParts: { sku: string; quantity: number }[];
}

// What My orders and an order's page show from the Control Tower (US-042)
export interface OrderTracking {
  // The latest status change, by the webshop, the warehouse, DHL or PRINTZ; null when the Control Tower has none
  latest: { status: string; organization: string; changedAt: Date } | null;
  // Every delay reported on the order, and Hong Kong's on its restocking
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
  // delays. A delay Hong Kong reported on a purchase order for one of the order's products moves the order's expected
  // delivery as well. tracking is null when the Control Tower can't be reached.
  async withTracking<T extends TrackedOrder>(orders: T[]): Promise<(T & { tracking: OrderTracking | null })[]> {
    const [followed, dates, history] = await Promise.all([
      shipmentService.follow(orders),
      orderTrackingService.getExpectedDeliveries(this.onItsWay(orders)),
      orderTrackingService.getHistory(),
    ]);
    const restockDelays = history ? await this.restockDelays(followed, history) : new Map<number, number>();

    return Promise.all(followed.map(async (order) => {
      const hongKongDays = restockDelays.get(order.id) ?? 0;
      const date = dates.get(order.id);
      const delayed = date && { ...date, estimatedDelivery: new Date(date.estimatedDelivery.getTime() + hongKongDays * DAY_MS) };
      const synced = await this.followExpectedDelivery(order, delayed);
      return { ...synced, tracking: history ? this.trackingOf(order.id, history, hongKongDays) : null };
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
  private trackingOf(orderId: number, history: ControlTowerHistory, hongKongDays: number): OrderTracking {
    const changes = (history.statusChanges.get(orderId) ?? []).filter(({ organization }) => organization !== HONG_KONG_ORGANIZATION);
    const last = changes.at(-1);
    const delays = (history.delays.get(orderId) ?? []).filter(({ organization }) => organization !== HONG_KONG_ORGANIZATION);
    if (hongKongDays > 0) delays.push({ organization: HONG_KONG_ORGANIZATION, days: hongKongDays });
    return {
      latest: last ? { status: last.newStatus, organization: last.organization, changedAt: last.changedAt } : null,
      delays,
    };
  }

  // The days Hong Kong delayed the restocking of each of these orders. A purchase order has no order id, so it is
  // matched to the order it was for: the warehouse requests it while it takes in the order (US-003), so it belongs to
  // the hand-over just before it (the Control Tower has when each was) whose order has a part with the same SKU and
  // quantity. Every hand-over counts, not only these orders', so each purchase order goes to one part of one order.
  // An order waits for its slowest restock, so it gets the longest delay of its purchase orders.
  private async restockDelays(orders: TrackedOrder[], history: ControlTowerHistory): Promise<Map<number, number>> {
    const days = new Map<number, number>();
    const wanted = new Set(orders.map(({ id }) => id));
    const ordered = new Set(orders.flatMap(({ orderParts }) => orderParts.map(({ sku, quantity }) => `${sku}×${quantity}`)));
    const purchaseOrders = history.purchaseOrders
      .filter(({ sku, quantity }) => ordered.has(`${sku}×${quantity}`))
      .sort((a, b) => a.requestedDate.getTime() - b.requestedDate.getTime());
    if (purchaseOrders.length === 0) return days;

    const handovers = [...history.statusChanges].flatMap(([orderId, changes]) =>
      changes.filter(isHandover).map(({ changedAt }) => ({ orderId, at: changedAt.getTime() })));
    const parts = await prisma.orderPart.findMany({
      where: { orderId: { in: [...new Set(handovers.map(({ orderId }) => orderId))] } },
      select: { id: true, orderId: true, sku: true, quantity: true },
    });

    const claimed = new Set<number>();
    const links: { orderId: number; purchaseOrderId: number }[] = [];
    for (const { id, sku, quantity, requestedDate } of purchaseOrders) {
      const requested = requestedDate.getTime();
      // The closest hand-over before the request first, then one just after it (clocks a little apart)
      const candidates = handovers
        .filter(({ at }) => requested - at >= -PURCHASE_ORDER_WINDOW_MS.before && requested - at <= PURCHASE_ORDER_WINDOW_MS.after)
        .sort((a, b) => Number(b.at <= requested) - Number(a.at <= requested) || Math.abs(requested - a.at) - Math.abs(requested - b.at));
      for (const { orderId } of candidates) {
        const part = parts.find((p) => p.orderId === orderId && !claimed.has(p.id) && p.sku === sku && p.quantity === quantity);
        if (!part) continue;
        claimed.add(part.id);
        if (wanted.has(orderId)) links.push({ orderId, purchaseOrderId: id });
        break;
      }
    }

    const delays = await Promise.all(links.map(({ purchaseOrderId }) => orderTrackingService.getPurchaseOrderDelay(purchaseOrderId)));
    links.forEach(({ orderId }, index) => days.set(orderId, Math.max(days.get(orderId) ?? 0, delays[index] ?? 0)));
    return days;
  }
}

export const orderSyncService = new OrderSyncService();

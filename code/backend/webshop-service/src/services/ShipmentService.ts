// DHL brings the order to the customer. DHL doesn't tell the webshop: the webshop asks DHL for the order's shipment
// whenever it reads the order, and moves the order to 'in transit' or 'delivered' once DHL got that far.
import type { OrderStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { ORDER_STATUS, type OrderStatusLabel, hasLabel, orderStatusService } from './OrderStatusService.js';
import { config } from '../config.js';

const DHL_SERVICE_URL = config.dhlServiceUrl;
const TIMEOUT_MS = 2000;

// DHL's last leg. Its other routes ("Hong Kong - warehouse", "warehouse - PRINTZ") bring products to the warehouse
// and to PRINTZ, so their "delivered" doesn't mean the customer has the order.
export const CUSTOMER_ROUTE = 'PRINTZ - customer';

// A shipment as DHL's GET /orders lists it; gfuOrderId is the webshop's order id
export interface Shipment {
  id: number;
  gfuOrderId: number;
  route: string;
  orderStatus: { label: string };
  // When DHL collected it; null while it is only booked
  pickupDate: string | null;
}

// What an order needs for its status to be brought up to date
export interface FollowedOrder {
  id: number;
  statusId: number;
  status: OrderStatus;
  updatedAt: Date;
}

// The orders DHL can move on: they went to the warehouse and haven't been delivered yet
const FOLLOWED = [ORDER_STATUS.processed, ORDER_STATUS.inTransit];

// What DHL's shipment to the customer means for the order: 'delivered' once DHL delivered it, 'in transit' once DHL
// left with it, also while one of its delays holds it up. Before that nothing changes: PRINTZ books DHL as soon as the
// order is ready, and DHL starts every booking at 'pickup planned', while the parcel is still at PRINTZ. DHL sets the pickup
// date when it leaves. A cancelled shipment moves nothing either.
export function statusFromShipment(shipment: Shipment): OrderStatusLabel | null {
  const label = shipment.orderStatus.label.trim().toLowerCase();
  if (label === 'delivered') return ORDER_STATUS.delivered;
  if (label === 'cancelled') return null;
  return label === 'in transit' || shipment.pickupDate ? ORDER_STATUS.inTransit : null;
}

let dhlDown = false;

export class ShipmentService {
  // Brings the orders that are 'processed' or 'in transit' up to date with DHL's shipment to the customer, and
  // returns every order with its current status. Orders only move forward: 'processed' to 'in transit' or
  // 'delivered', 'in transit' to 'delivered'. The change isn't sent to the Control Tower: DHL already sent it
  // there, and sent again by the webshop it would make the Control Tower think the webshop has the order.
  // When DHL can't be reached, the orders keep the status they have.
  async follow<T extends FollowedOrder>(orders: T[]): Promise<T[]> {
    const followed = orders.filter((order) => hasLabel(order.status, ...FOLLOWED));
    if (followed.length === 0) return orders;
    const shipments = await this.customerShipments(followed.map((order) => order.id));
    if (shipments.size === 0) return orders;

    return Promise.all(orders.map(async (order) => {
      const shipment = shipments.get(order.id);
      const label = shipment && hasLabel(order.status, ...FOLLOWED) ? statusFromShipment(shipment) : null;
      if (!label || hasLabel(order.status, label)) return order;

      const status = await orderStatusService.getByLabel(label);
      // Only if the order still has the status it was read with, so a customer's action at the same moment
      // (e.g. confirm receipt) is never undone
      const { count } = await prisma.order.updateMany({
        where: { id: order.id, statusId: order.statusId },
        data: { statusId: status.id },
      });
      if (count === 0) return order;
      const { updatedAt } = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { updatedAt: true } });
      return { ...order, statusId: status.id, status, updatedAt };
    }));
  }

  // The newest shipment to the customer of each order, by GFU order id (DHL may have booked one twice). One request
  // to DHL: filtered by gfuOrderId for a single order, the whole list for several. Empty when DHL can't be reached;
  // that is logged once, until DHL answers again.
  private async customerShipments(gfuOrderIds: number[]): Promise<Map<number, Shipment>> {
    const query = gfuOrderIds.length === 1 ? `?gfuOrderId=${gfuOrderIds[0]}` : '';
    try {
      const res = await fetch(`${DHL_SERVICE_URL}/orders${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = await res.json() as { data?: unknown };
      if (!Array.isArray(body.data)) throw new Error('response has no list of shipments');
      dhlDown = false;

      const wanted = new Set(gfuOrderIds);
      const newest = new Map<number, Shipment>();
      for (const shipment of body.data as Shipment[]) {
        if (shipment.route?.trim().toLowerCase() !== CUSTOMER_ROUTE.toLowerCase() || !wanted.has(shipment.gfuOrderId)) continue;
        const known = newest.get(shipment.gfuOrderId);
        if (!known || shipment.id > known.id) newest.set(shipment.gfuOrderId, shipment);
      }
      return newest;
    } catch (err) {
      if (!dhlDown) {
        const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
        console.warn(`DHL service at ${DHL_SERVICE_URL} unavailable (${reason}); orders stay at their status until it answers`);
        dhlDown = true;
      }
      return new Map();
    }
  }
}

export const shipmentService = new ShipmentService();

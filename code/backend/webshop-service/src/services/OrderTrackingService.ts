import type { ReportedDelay } from '../lib/delays.js';
import { ORDER_STATUS, hasLabel } from './OrderStatusService.js';

// The webshop tells the Control Tower about each new order and about every status change of an order,
// and reads the expected delivery back from it, with the delays the other services reported
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// A slow Control Tower shouldn't hold up the webshop
const TIMEOUT_MS = 2000;

// The webshop's name exactly as the Control Tower seed has it (case-sensitive): the author of its status changes
export const WEBSHOP_ORGANIZATION = 'Webshop';
// Hong Kong's name in the Control Tower. Its updates are on purchase orders, not on customer orders, so they only
// show as a delay of the orders that wait for them, never as a status (US-042).
export const HONG_KONG_ORGANIZATION = 'Hong Kong';
// The status the Control Tower gives an order the webshop creates there
export const CONTROL_TOWER_NEW_ORDER_STATUS = 'CREATED';

export interface NewOrder {
  id: number;
  customerId: number;
  estimatedDelivery: Date | null;
}

// The expected delivery and the customer the Control Tower has for an order
export interface ControlTowerDate {
  estimatedDelivery: Date;
  customer: number;
}

// A status change of an order at the Control Tower, with the name of the organization that made it
export interface ControlTowerStatusChange {
  organization: string;
  lastStatus: string;
  newStatus: string;
  changedAt: Date;
}

// A delay as the Control Tower's GET /delays lists it
interface ControlTowerDelay {
  orderId: number;
  // The organization's name
  author: string;
  days: number;
  reason: string | null;
  reportedAt: string;
}

// What the Control Tower knows about every order, besides its expected delivery
export interface ControlTowerHistory {
  // By order id, oldest first
  statusChanges: Map<number, ControlTowerStatusChange[]>;
  // By order id, in the order they were reported
  delays: Map<number, ReportedDelay[]>;
}

// Whether reading from the Control Tower failed last time, so that is logged once, not on every page view
let controlTowerUnreadable = false;

const warnUnreadable = (what: string, err: unknown) => {
  if (!controlTowerUnreadable) {
    console.warn(`${what} could not be read from the Control Tower at ${CONTROL_TOWER_SERVICE_URL} (${reasonOf(err)}); the webshop shows its own until it answers`);
    controlTowerUnreadable = true;
  }
};

const reasonOf = (err: unknown) =>
  err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : String(err);

export class OrderTrackingService {
  // POST /orders at the Control Tower, with the same id as in the webshop. The order starts at the Webshop as CREATED.
  // If the Control Tower can't be reached, the order is still created in the webshop; only a warning is logged.
  async reportNewOrder(order: NewOrder) {
    await this.send(`Order ${order.id}`, 'POST', '/orders', {
      id: order.id,
      customer: order.customerId,
      status: CONTROL_TOWER_NEW_ORDER_STATUS,
      estimatedDeliveryTime: (order.estimatedDelivery ?? new Date()).toISOString(),
    });
  }

  // POST /status-changes at the Control Tower, with the webshop as the author. A status with a delay sends it
  // along as delayDays: the Control Tower then moves its expected delivery later and adds a task for its staff.
  // The change is already saved in the webshop, so a Control Tower that can't be reached or refuses it is only logged.
  // note: what staff need to know about the change, e.g. the reason and products of a return (#247)
  async reportStatusChange(orderId: number, lastStatus: string, newStatus: { label: string; delay: number }, note?: string) {
    await this.send(`The status change of order ${orderId}`, 'POST', '/status-changes', {
      orderId,
      author: WEBSHOP_ORGANIZATION,
      lastStatus,
      newStatus: newStatus.label,
      ...(newStatus.delay > 0 && { delayDays: newStatus.delay }),
      // Once the customer confirms that the order arrived, the Control Tower closes the tasks about its delays
      ...(hasLabel(newStatus, ORDER_STATUS.received) && { withCustomer: true }),
      ...(note && { note }),
    });
  }

  // PATCH /orders/:id at the Control Tower: the webshop's staff moved the expected delivery (PATCH /orders/:id here),
  // so the Control Tower, which the webshop reads the date back from, has the same one
  async reportExpectedDelivery(orderId: number, estimatedDelivery: Date) {
    await this.send(`The expected delivery of order ${orderId}`, 'PATCH', `/orders/${orderId}`, {
      estimatedDeliveryTime: estimatedDelivery.toISOString(),
    });
  }

  // The expected delivery the Control Tower has for each order, with the delays the other services reported to it
  // (DHL, PRINTZ, the warehouse) added (US-008, US-042), and the customer it has for the order. One request:
  // GET /orders/:id for one order, GET /orders for several. Orders it doesn't know are left out. When it can't be
  // reached the map is empty, which is logged once until it answers again.
  async getExpectedDeliveries(orderIds: number[]): Promise<Map<number, ControlTowerDate>> {
    const dates = new Map<number, ControlTowerDate>();
    if (orderIds.length === 0) return dates;
    const path = orderIds.length === 1 ? `/orders/${orderIds[0]}` : '/orders';
    try {
      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status === 404) {
        controlTowerUnreadable = false;
        return dates;
      }
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = await res.json() as { data?: unknown };
      const orders = (Array.isArray(body.data) ? body.data : [body.data]) as { id?: unknown; customer?: unknown; estimatedDeliveryTime?: unknown }[];
      const wanted = new Set(orderIds);
      for (const order of orders) {
        const date = typeof order?.estimatedDeliveryTime === 'string' ? new Date(order.estimatedDeliveryTime) : null;
        if (typeof order.id === 'number' && wanted.has(order.id) && typeof order.customer === 'number' && date && !isNaN(date.getTime())) {
          dates.set(order.id, { estimatedDelivery: date, customer: order.customer });
        }
      }
      controlTowerUnreadable = false;
    } catch (err) {
      warnUnreadable('Expected deliveries', err);
    }
    return dates;
  }

  // US-042: the status changes and delays of every order, from the Control Tower's lists (GET /status-changes, /delays and
  // /organizations for the authors' names), read at the same time. null when the Control Tower can't be reached.
  async getHistory(): Promise<ControlTowerHistory | null> {
    try {
      const [organizations, statusChanges, delays] = await Promise.all([
        this.readList<{ id: number; name: string }>('/organizations'),
        this.readList<{ orderId: number; author: number; lastStatus: string; newStatus: string; changedAt: string }>('/status-changes'),
        this.readDelays(),
      ]);
      controlTowerUnreadable = false;
      const names = new Map(organizations.map(({ id, name }) => [id, name]));

      const history: ControlTowerHistory = { statusChanges: new Map(), delays };
      for (const change of statusChanges) {
        const list = history.statusChanges.get(change.orderId) ?? [];
        list.push({
          organization: names.get(change.author) ?? `Organization ${change.author}`,
          lastStatus: change.lastStatus,
          newStatus: change.newStatus,
          changedAt: new Date(change.changedAt),
        });
        history.statusChanges.set(change.orderId, list);
      }
      // The Control Tower lists them by id; the seed's history isn't in time order, so they are sorted by time
      for (const list of history.statusChanges.values()) list.sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());

      return history;
    } catch (err) {
      warnUnreadable('The orders\' history', err);
      return null;
    }
  }

  // The delays of every order, by order id; null when the Control Tower can't be reached
  async getDelays(): Promise<Map<number, ReportedDelay[]> | null> {
    try {
      const delays = await this.readDelays();
      controlTowerUnreadable = false;
      return delays;
    } catch (err) {
      warnUnreadable('The delays', err);
      return null;
    }
  }

  // GET /delays at the Control Tower. It has the delays reported on an order, and those Hong Kong and DHL reported on
  // a purchase order the order waits for
  private async readDelays(): Promise<Map<number, ReportedDelay[]>> {
    const delays = new Map<number, ReportedDelay[]>();
    for (const { orderId, author, days, reason, reportedAt } of await this.readList<ControlTowerDelay>('/delays')) {
      const list = delays.get(orderId) ?? [];
      list.push({ organization: author, days, reason, reportedAt: new Date(reportedAt) });
      delays.set(orderId, list);
    }
    return delays;
  }

  // A list endpoint of the Control Tower without ?limit, so it answers everything
  private async readList<T>(path: string): Promise<T[]> {
    const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    const { data } = await res.json() as { data?: unknown };
    if (!Array.isArray(data)) throw new Error(`${path} answered no list`);
    return data as T[];
  }

  private async send(what: string, method: 'POST' | 'PATCH', path: string, body: unknown) {
    try {
      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        // Every service answers { meta, error: { message } } on failure
        const json = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new Error(`status ${res.status}${json?.error?.message ? `: ${json.error.message}` : ''}`);
      }
    } catch (err) {
      console.warn(`${what} could not be sent to the Control Tower at ${CONTROL_TOWER_SERVICE_URL} (${reasonOf(err)})`);
    }
  }
}

export const orderTrackingService = new OrderTrackingService();

import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { PICKED_UP_STATUS_LABEL, withExpectedDelivery } from '../lib/expectedDelivery.js';
import type { CreateOrderInput, OrderFilterQuery, PaginationQuery } from '../validation/schemas.js';
import type { Status } from '../generated/prisma/client.js';

// Every order is returned with its full status (orderStatus), not just the status id
const withStatus = { orderStatus: true } as const;

// The Control Tower keeps the history of every order; DHL sends it each of its status changes
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// Where a delivered order is handed over to
const PRINTZ_SERVICE_URL = process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005';
const REQUEST_TIMEOUT_MS = 5000;

// The author is the organization's name exactly as the Control Tower seed has it (case-sensitive)
const DHL_ORGANIZATION = 'DHL';
// The status before an order's first status, as in the Control Tower seed
const NO_STATUS = 'NONE';

// DHL's last status: the order has arrived at the end of its route
const DELIVERED_STATUS = 'delivered';
// The status the warehouse and PRINTZ give an order that has arrived there
const RECEIVED_STATUS = 'Received';
// On this route the gfuOrderId is a purchase order id from the Control Tower, not a customer order.
// It is also the only route that crosses a border, so the only one that goes through customs
const PURCHASE_ORDER_ROUTE = 'Hong Kong - warehouse';
const CUSTOMS_STATUS = 'stuck in customs';
// The last route: delivered here means that the customer has the order
const CUSTOMER_ROUTE = 'PRINTZ - customer';

type OrderWithStatus = Awaited<ReturnType<OrderService['getOrderById']>>;

export class OrderService {
  // --- Orders ---

  // Every order also gets its expectedDeliveryDate, calculated from the pickup date
  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }, { route, gfuOrderId }: OrderFilterQuery = {}) {
    const orders = await prisma.order.findMany({
      where: { route, gfuOrderId },
      include: withStatus,
      orderBy: { id: 'asc' },
      skip: offset,
      take: limit,
    });
    return orders.map(withExpectedDelivery);
  }

  async getOrderById(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: withStatus });
    if (!order) throw new HttpError(404, 'Order not found');
    return withExpectedDelivery(order);
  }

  // New orders start at the initial status: the one with the lowest id ('pickup planned' in the seed, #269)
  async createOrder(input: CreateOrderInput) {
    const initialStatus = await prisma.status.findFirst({ orderBy: { id: 'asc' } });
    if (!initialStatus) throw new HttpError(409, 'No statuses exist yet, so the order cannot be created');
    const order = await prisma.order.create({
      data: { ...input, statusId: initialStatus.id },
      include: withStatus,
    });
    await this.notifyControlTower(order.gfuOrderId, NO_STATUS, order.orderStatus, order.route);
    return withExpectedDelivery(order);
  }

  // Every status change goes to the Control Tower. The first move to 'in transit' sets the pickup date.
  // Once the order is delivered, it is also handed over to the service at the end of its route.
  // The status the order already has is refused: the Control Tower would add its delay a second time.
  async changeOrderStatus(id: number, statusId: number) {
    const order = await this.getOrderById(id);
    const status = await this.getStatusById(statusId);
    if (status.id === order.statusId) throw new HttpError(409, `The order is already '${status.label}'`);
    if (status.label === CUSTOMS_STATUS && order.route !== PURCHASE_ORDER_ROUTE) {
      throw new HttpError(409, `Only orders from Hong Kong go through customs; this one is on '${order.route}'`);
    }
    const pickedUpNow = status.label === PICKED_UP_STATUS_LABEL && !order.pickupDate;
    // What held the order up before the pickup is in the pickup date already
    const delayDays = pickedUpNow ? 0 : order.delayDays + status.delayDays;
    const updated = withExpectedDelivery(await prisma.order.update({
      where: { id },
      data: { statusId, delayDays, ...(pickedUpNow && { pickupDate: new Date() }) },
      include: withStatus,
    }));
    await this.notifyControlTower(updated.gfuOrderId, order.orderStatus.label, updated.orderStatus, updated.route);

    const justDelivered = updated.orderStatus.label === DELIVERED_STATUS && order.orderStatus.label !== DELIVERED_STATUS;
    if (justDelivered) await this.handOverToNextService(updated);
    return updated;
  }

  // --- Other services ---
  // The change is already saved in DHL, so a service that is down or doesn't know the order
  // is logged instead of failing the request.

  // Sends the status change to the Control Tower, which also adds any delay to the expected delivery.
  // The order id there is the GFU order id.
  private async notifyControlTower(gfuOrderId: number, lastStatus: string, newStatus: Status, route: string) {
    // A purchase order isn't a Control Tower order, so its id would update the wrong order there
    if (route === PURCHASE_ORDER_ROUTE) return this.reportPurchaseOrder(gfuOrderId, newStatus);
    try {
      await this.requestJson('POST', `${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
        orderId: gfuOrderId,
        author: DHL_ORGANIZATION,
        lastStatus,
        newStatus: newStatus.label,
        ...(newStatus.delayDays > 0 && { delayDays: newStatus.delayDays }),
        // Delivering to PRINTZ is 'delivered' too, so the Control Tower can't tell from the status
        ...(newStatus.label === DELIVERED_STATUS && route === CUSTOMER_ROUTE && { withCustomer: true }),
      });
    } catch (error) {
      console.error(`Status change of order ${gfuOrderId} was saved, but not sent to the Control Tower:`, error);
    }
  }

  // On the route from Hong Kong the status goes to the purchase order in the Control Tower,
  // which adds any delay to its expected arrival at the warehouse
  private async reportPurchaseOrder(purchaseOrderId: number, { label, delayDays }: Status) {
    try {
      await this.requestJson('POST', `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${purchaseOrderId}/status`, {
        author: DHL_ORGANIZATION,
        // 'in transit' → 'In transit': the statuses of a purchase order start with a capital letter
        status: label.charAt(0).toUpperCase() + label.slice(1),
        delayDays,
        changedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error(`Status change of purchase order ${purchaseOrderId} was saved, but not sent to the Control Tower:`, error);
    }
  }

  // The next service on the route sets its order to 'Received'. For 'PRINTZ - customer' the customer is
  // the end of the route, so only the Control Tower (already told above) needs to know.
  // For 'Hong Kong - warehouse' the gfuOrderId is a purchase order id, not a warehouse order: the warehouse
  // staff confirm the reception themselves (POST /warehouse/purchase-orders/:id/receive)
  private async handOverToNextService(order: OrderWithStatus) {
    try {
      if (order.route === 'warehouse - PRINTZ') {
        // PRINTZ has its own order ids, one order per product, so its orders are found by GFU order id
        const printzOrders = await this.requestJson<{ id: number }[]>(
          'GET',
          `${PRINTZ_SERVICE_URL}/orders?gfuOrderId=${order.gfuOrderId}`,
        );
        if (printzOrders.length === 0) throw new Error(`PRINTZ has no order for GFU order ${order.gfuOrderId}`);
        // PRINTZ keeps the fragile tag and sends it back when it books DHL to bring the order to the customer
        for (const printzOrder of printzOrders) {
          await this.requestJson('PATCH', `${PRINTZ_SERVICE_URL}/orders/${printzOrder.id}`, { fragile: order.fragile });
        }
        await this.setReceived(PRINTZ_SERVICE_URL, printzOrders.map((printzOrder) => printzOrder.id));
      }
    } catch (error) {
      console.error(`Order ${order.gfuOrderId} was delivered on '${order.route}', but not handed over:`, error);
    }
  }

  // Sets the given orders of a service to its 'Received' status
  private async setReceived(serviceUrl: string, orderIds: number[]) {
    const statuses = await this.requestJson<{ id: number; label: string }[]>('GET', `${serviceUrl}/statuses`);
    const received = statuses.find((status) => status.label === RECEIVED_STATUS);
    if (!received) throw new Error(`${serviceUrl} has no '${RECEIVED_STATUS}' status`);

    for (const orderId of orderIds) {
      await this.requestJson('POST', `${serviceUrl}/orders/${orderId}/status`, { statusId: received.id });
    }
  }

  // Every service answers { meta, data } on success and { meta, error: { message } } on failure
  private async requestJson<T = unknown>(method: 'GET' | 'POST' | 'PATCH', url: string, body?: unknown): Promise<T> {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json = (await response.json().catch(() => undefined)) as { data?: T; error?: { message?: string } } | undefined;
    if (!response.ok) {
      throw new Error(`${method} ${url} failed (${response.status}): ${json?.error?.message ?? 'no message'}`);
    }
    return json?.data as T;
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

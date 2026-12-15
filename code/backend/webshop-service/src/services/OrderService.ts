import type { OrderGetPayload, OrderInclude } from '../generated/prisma/models.js';
import type { OrderStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, PaginationQuery, PlaceOrderInput, UpdateOrderInput } from '../validation/schemas.js';
import { customerService, omitPassword } from './CustomerService.js';
import { deliveryService } from './DeliveryService.js';
import { notificationService } from './NotificationService.js';
import { ORDER_DEFECT, orderDefectService } from './OrderDefectService.js';
import { HANDOVER_STATUS, ORDER_STATUS, WEBSHOP_STATUSES, hasLabel, orderStatusService } from './OrderStatusService.js';
import { productionOrderService } from './ProductionOrderService.js';
import { orderSyncService } from './OrderSyncService.js';
import { productService } from './ProductService.js';
import { warehouseOrderService } from './WarehouseOrderService.js';
import { CONTROL_TOWER_NEW_ORDER_STATUS, orderTrackingService } from './OrderTrackingService.js';

// Everything the order page shows: the customer, the status, and each part with its product, customization and reports
const orderDetails = {
  customer: { omit: omitPassword },
  status: true,
  orderParts: {
    orderBy: { id: 'asc' },
    include: { product: true, orderPartText: true, image: true, orderReports: { include: { orderDefect: true } } },
  },
} satisfies OrderInclude;

type OrderWithDetails = OrderGetPayload<{ include: typeof orderDetails }>;

// These payments arrive straight away, so the order goes on to the warehouse as soon as it is placed.
// A bank transfer takes a while: the order waits at 'placed' until the webshop's staff see the payment.
export const INSTANT_PAYMENT_METHODS = ['credit-card', 'wero'];

const DAY_MS = 24 * 60 * 60 * 1000;

// How far along the webshop's own statuses an order is: placed 0, payment delayed 1, processed 2
const webshopStep = (status: { label: string }) => WEBSHOP_STATUSES.findIndex((label) => hasLabel(status, label));

export type UpdateOrderWithDelayInput = UpdateOrderInput & { delayReason?: string };

export interface ReturnOrderInput {
  reason: string;
  // Without parts, every product in the order is returned in full
  parts?: { orderPartId: number; quantity: number }[];
}

export class OrderService {
  // With each part's SKU, quantity and product, so the Control Tower can show what was ordered in one request.
  // In transit and delivered are brought up to date from DHL first, and the expected delivery from the Control Tower
  // (one request to each for the whole list).
  async getAll({ limit, offset }: PaginationQuery) {
    const orders = await prisma.order.findMany({
      include: {
        customer: { omit: omitPassword },
        status: true,
        orderParts: { orderBy: { id: 'asc' }, include: { product: true } },
      },
      orderBy: { id: 'asc' },
      take: limit,
      skip: offset,
    });
    return orderSyncService.bringUpToDate(orders);
  }

  // Every read of an order, also before a status change or a customer's action, first asks DHL whether it is
  // in transit or delivered by now and the Control Tower for its expected delivery, so those always see the order
  // as it is now
  async getById(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: orderDetails });
    if (!order) throw new HttpError(404, 'Order not found');
    const [followed] = await orderSyncService.bringUpToDate([order]);
    return followed;
  }

  // GET /orders/:id: the order's page. Besides DHL and the expected delivery it gets its tracking from the
  // Control Tower (US-042) and its production orders from PRINTZ (US-012), asked at the same time.
  async getWithProductionOrders(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: orderDetails });
    if (!order) throw new HttpError(404, 'Order not found');
    const [[tracked], productionOrders] = await Promise.all([
      orderSyncService.withTracking([order]),
      productionOrderService.getProductionOrders(order.id),
    ]);
    return { ...tracked, productionOrders };
  }

  // Without an estimated delivery the order gets the standard one;
  // adding products moves it later when they need restocking (FR20, FR23)
  async create(input: CreateOrderInput) {
    const customer = await customerService.getById(input.customerId);
    await orderStatusService.getById(input.statusId);
    const order = await prisma.order.create({
      data: {
        ...input,
        customerType: customer.type,
        estimatedDelivery: input.estimatedDelivery ?? deliveryService.estimateWithoutRestock().estimatedDelivery,
      },
      include: orderDetails,
    });
    await orderTrackingService.reportNewOrder(order);
    await orderTrackingService.reportStatusChange(order.id, CONTROL_TOWER_NEW_ORDER_STATUS, order.status);
    return order;
  }

  // The customer places an order with all its parts at once (FR27, Order Custom Product steps 7-8).
  // The order starts at 'placed', the first status of the webshop's flow, and is reported to the Control Tower.
  // Paid by card or Wero, it moves on to 'processed' straight away, which hands it to the warehouse; the warehouse
  // takes each part out of stock or orders it from Hong Kong. Paid by bank transfer, it waits at 'placed'.
  async place({ customerId, paymentMethod, parts, deliveryAddress }: PlaceOrderInput) {
    const customer = await customerService.getById(customerId);

    const products = await Promise.all(parts.map(({ sku }) => productService.findBySku(sku)));
    parts.forEach(({ sku, customization, imagePath }, index) => {
      // B1: a customized product can only be ordered once its color, size and text are chosen
      if (products[index].customizable && !customization) {
        throw new HttpError(400, `${sku} is customizable; choose its color, size and text first`);
      }
      if (!products[index].customizable && (customization || imagePath)) {
        throw new HttpError(400, `${sku} is a pre-made product and can't be customized`);
      }
    });

    const placed = await orderStatusService.getByLabel(ORDER_STATUS.placed);
    // Asked before the warehouse takes the order out of stock, so the estimate sees the stock the customer saw
    const estimatedDelivery = await this.estimateDelivery(parts);
    const priceCents = parts.reduce((sum, { quantity }, index) => sum + products[index].priceCents * quantity, 0);

    // One nested create, so the order is saved with all its parts, texts and images or not at all
    const order = await prisma.order.create({
      data: {
        customerId,
        // US-007: the order keeps the customer's type, also when the account changes later
        customerType: customer.type,
        paymentMethod,
        priceCents,
        statusId: placed.id,
        estimatedDelivery,
        deliveryAddress,
        orderParts: {
          create: parts.map(({ sku, quantity, customization, imagePath }) => ({
            sku,
            quantity,
            orderPartText: customization ? { create: customization } : undefined,
            image: imagePath ? { create: { path: imagePath } } : undefined,
          })),
        },
      },
      include: orderDetails,
    });

    // The Control Tower first: every status change after this, the webshop's and the warehouse's, goes to its order with this id
    await orderTrackingService.reportNewOrder(order);
    await orderTrackingService.reportStatusChange(order.id, CONTROL_TOWER_NEW_ORDER_STATUS, order.status);
    if (!INSTANT_PAYMENT_METHODS.includes(paymentMethod)) return order;
    return this.moveTo(order, await orderStatusService.getByLabel(HANDOVER_STATUS));
  }

  // POST /orders/:id/status: moves an order on in the flow, by the webshop's staff
  async changeStatus(id: number, statusId: number) {
    const order = await this.getById(id);
    const status = await orderStatusService.getById(statusId);
    if (status.id === order.statusId) throw new HttpError(409, `The order is already "${status.label}"`);
    this.checkStatusChange(order, status);
    return this.moveTo(order, status);
  }

  // Which statuses can be chosen, so an order only moves along the flow and goes to the warehouse once:
  // - the webshop's own (placed, payment delayed, processed) only while the order is still at the webshop, and only
  //   forward: a delayed payment can't go back to placed, so its delay is added once (the Control Tower, which also
  //   added it, can't take days off again);
  // - processed only with at least one product, because the warehouse and PRINTZ refuse an order without any;
  // - never in transit or delivered: the webshop reads those from DHL (see ShipmentService);
  // - the customer's (received, issue reported, return requested) only through their own actions.
  private checkStatusChange(order: OrderWithDetails, status: OrderStatus) {
    const atWebshop = hasLabel(order.status, ORDER_STATUS.placed, ORDER_STATUS.paymentDelayed);
    if (hasLabel(status, ...WEBSHOP_STATUSES)) {
      if (!atWebshop) {
        throw new HttpError(409, `The order already went to the warehouse (it is "${order.status.label}"), so it can't be "${status.label}" again`);
      }
      if (webshopStep(status) < webshopStep(order.status)) {
        throw new HttpError(409, `The order is "${order.status.label}", so it can't go back to "${status.label}"`);
      }
      if (hasLabel(status, HANDOVER_STATUS) && order.orderParts.length === 0) {
        throw new HttpError(409, `The order has no products yet, so it can't be "${status.label}": the warehouse and PRINTZ need at least one`);
      }
    } else if (hasLabel(status, ORDER_STATUS.inTransit, ORDER_STATUS.delivered)) {
      throw new HttpError(409, `"${status.label}" comes from DHL: the webshop reads it from DHL's shipment to the customer`);
    } else if (hasLabel(status, ORDER_STATUS.received, ORDER_STATUS.issueReported, ORDER_STATUS.returnRequested)) {
      throw new HttpError(409, `The customer sets "${status.label}": use confirm receipt, report a problem or return`);
    } else {
      throw new HttpError(409, `"${status.label}" is not part of the order flow`);
    }
  }

  // Saves the new status and tells the Control Tower. A status with a delay moves the expected delivery that
  // many days later and emails the customer why (FR21). Reaching the webshop's last status, 'processed', hands
  // the order to the warehouse and creates its production order at PRINTZ, at the same time; checkStatusChange
  // makes sure that happens only once.
  private async moveTo(order: OrderWithDetails, status: OrderStatus) {
    const previous = order.estimatedDelivery;
    const delayedTo = status.delay > 0 && previous ? new Date(previous.getTime() + status.delay * DAY_MS) : null;
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { statusId: status.id, ...(delayedTo && { estimatedDelivery: delayedTo }) },
      include: orderDetails,
    });
    if (delayedTo && previous) {
      await notificationService.sendDelay(order.customer, order.id, status.description, delayedTo, previous);
    }
    await orderTrackingService.reportStatusChange(order.id, order.status.label, status);
    if (hasLabel(status, HANDOVER_STATUS)) {
      await Promise.all([
        // US-014: both put B2B orders first, so they get the order's customer type (and PRINTZ its order date)
        warehouseOrderService.send(order.id, updated.orderParts, updated.customerType),
        productionOrderService.send(order.id, updated.orderParts, updated.customerType, updated.createdAt),
      ]);
    }
    return updated;
  }

  // An order arrives when its slowest product does (US-082). Parts with the same SKU (e.g. two mugs with
  // different texts) come out of the same stock, so their quantities are estimated together.
  private async estimateDelivery(parts: { sku: string; quantity: number }[]) {
    const quantities = new Map<string, number>();
    for (const { sku, quantity } of parts) quantities.set(sku, (quantities.get(sku) ?? 0) + quantity);

    const estimates = await Promise.all(
      [...quantities].map(([sku, quantity]) => deliveryService.estimate(sku, quantity)),
    );
    return new Date(Math.max(...estimates.map(({ estimatedDelivery }) => estimatedDelivery.getTime())));
  }

  // FR21: moving the estimated delivery later is a delay, so the customer is emailed the reason and the new date
  // A new statusId follows the same rules as POST /orders/:id/status, so it reaches the Control Tower too;
  // they are checked before anything is saved.
  async update(id: number, { delayReason, statusId, ...input }: UpdateOrderWithDelayInput) {
    const order = await this.getById(id);
    const status = statusId !== undefined && statusId !== order.statusId ? await orderStatusService.getById(statusId) : null;
    if (status) this.checkStatusChange(order, status);

    const previous = order.estimatedDelivery;
    const next = input.estimatedDelivery;
    const delay = previous && next && next > previous ? { previous, next } : null;
    if (delay && !delayReason) {
      throw new HttpError(400, 'A delay reason is required when the estimated delivery moves later');
    }

    const updated = await prisma.order.update({ where: { id }, data: input, include: orderDetails });
    if (delay && delayReason) {
      await notificationService.sendDelay(order.customer, id, delayReason, delay.next, delay.previous);
    }
    // The webshop reads the expected delivery back from the Control Tower, so it gets the new one too
    if (next && next.getTime() !== previous?.getTime()) await orderTrackingService.reportExpectedDelivery(id, next);
    return status ? this.moveTo(updated, status) : updated;
  }

  // FR25: the customer confirms that a shipped order arrived complete and undamaged.
  // An order can be confirmed only once (B2); updatedAt records when.
  async confirmReceipt(id: number) {
    const order = await this.getById(id);
    if (hasLabel(order.status, ORDER_STATUS.received)) {
      throw new HttpError(409, 'This order has already been confirmed as received');
    }
    if (!hasLabel(order.status, ORDER_STATUS.inTransit, ORDER_STATUS.delivered)) {
      throw new HttpError(409, `Only orders in transit or delivered can be confirmed as received; this order is "${order.status.label}"`);
    }

    const received = await orderStatusService.getByLabel(ORDER_STATUS.received);
    const updated = await prisma.order.update({ where: { id }, data: { statusId: received.id }, include: orderDetails });
    await orderTrackingService.reportStatusChange(id, order.status.label, received);
    return updated;
  }

  // FR28: return a delivered order, in full or only some products (US-093).
  // Each returned part is stored as an order report with the "Return" defect, holding the quantity and reason.
  async requestReturn(id: number, { reason, parts }: ReturnOrderInput) {
    const order = await this.getById(id);
    if (hasLabel(order.status, ORDER_STATUS.returnRequested)) {
      throw new HttpError(409, 'A return has already been requested for this order');
    }
    if (!hasLabel(order.status, ORDER_STATUS.delivered, ORDER_STATUS.received, ORDER_STATUS.issueReported)) {
      throw new HttpError(409, `Only delivered orders can be returned; this order is "${order.status.label}"`);
    }

    const returns = parts ?? order.orderParts.map((part) => ({ orderPartId: part.id, quantity: part.quantity }));
    if (returns.length === 0) throw new HttpError(400, 'This order has no products to return');
    if (new Set(returns.map(({ orderPartId }) => orderPartId)).size !== returns.length) {
      throw new HttpError(400, 'Each order part can be listed only once');
    }
    const returnedParts = returns.map(({ orderPartId, quantity }) => {
      const part = order.orderParts.find((p) => p.id === orderPartId);
      if (!part) throw new HttpError(400, `Order part ${orderPartId} is not part of this order`);
      if (quantity > part.quantity) throw new HttpError(400, `At most ${part.quantity} of ${part.sku} can be returned`);
      if (part.orderReports.some((report) => hasLabel(report.orderDefect, ORDER_DEFECT.return))) {
        throw new HttpError(409, `${part.sku} has already been returned`);
      }
      return { part, quantity };
    });

    const returnDefect = await orderDefectService.getByLabel(ORDER_DEFECT.return);
    const returnRequested = await orderStatusService.getByLabel(ORDER_STATUS.returnRequested);
    // One transaction: if a return can't be saved, the order status stays as it was
    await prisma.$transaction([
      prisma.orderReport.createMany({
        data: returnedParts.map(({ part, quantity }) => ({
          orderPartId: part.id,
          orderDefectId: returnDefect.id,
          additionalInfo: `Return ${quantity} of ${part.quantity}: ${reason}`,
        })),
      }),
      prisma.order.update({ where: { id }, data: { statusId: returnRequested.id } }),
    ]);
    // The Control Tower makes a task of it for the staff, so it needs the reason and what comes back (#247)
    await orderTrackingService.reportStatusChange(id, order.status.label, returnRequested, returnNote(reason, returnedParts));
    return this.getById(id);
  }
}

// "Damaged: the print is smudged (returns 1 of 2 × 02-L-W-00, 1 of 1 × 03-M-B-00)"
export function returnNote(reason: string, returned: { part: { sku: string; quantity: number }; quantity: number }[]) {
  const products = returned.map(({ part, quantity }) => `${quantity} of ${part.quantity} × ${part.sku}`).join(', ');
  return `${reason} (returns ${products})`;
}

export const orderService = new OrderService();

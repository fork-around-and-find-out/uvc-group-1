import type { OrderInclude } from '../generated/prisma/models.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderInput, PaginationQuery, PlaceOrderInput, UpdateOrderInput } from '../validation/schemas.js';
import { customerService, omitPassword } from './CustomerService.js';
import { deliveryService } from './DeliveryService.js';
import { notificationService } from './NotificationService.js';
import { ORDER_DEFECT, orderDefectService } from './OrderDefectService.js';
import { ORDER_STATUS, hasLabel, orderStatusService } from './OrderStatusService.js';
import { productionOrderService } from './ProductionOrderService.js';
import { productService } from './ProductService.js';
import { warehouseOrderService } from './WarehouseOrderService.js';
import { orderTrackingService } from './OrderTrackingService.js';

// Everything the order page shows: the customer, the status, and each part with its product, customization and reports
const orderDetails = {
  customer: { omit: omitPassword },
  status: true,
  orderParts: {
    orderBy: { id: 'asc' },
    include: { product: true, orderPartText: true, image: true, orderReports: { include: { orderDefect: true } } },
  },
} satisfies OrderInclude;

export type UpdateOrderWithDelayInput = UpdateOrderInput & { delayReason?: string };

export interface ReturnOrderInput {
  reason: string;
  // Without parts, every product in the order is returned in full
  parts?: { orderPartId: number; quantity: number }[];
}

export class OrderService {
  // With each part's SKU, quantity and product, so the Control Tower can show what was ordered in one request
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.order.findMany({
      include: {
        customer: { omit: omitPassword },
        status: true,
        orderParts: { orderBy: { id: 'asc' }, include: { product: true } },
      },
      orderBy: { id: 'asc' },
      take: limit,
      skip: offset,
    });
  }

  async getById(id: number) {
    const order = await prisma.order.findUnique({ where: { id }, include: orderDetails });
    if (!order) throw new HttpError(404, 'Order not found');
    return order;
  }

  async getWithProductionOrders(id: number) {
    const order = await this.getById(id);
    return { ...order, productionOrders: await productionOrderService.getProductionOrders(order.id) };
  }

  // Without an estimated delivery the order gets the standard one;
  // adding products moves it later when they need restocking (FR20, FR23)
  async create(input: CreateOrderInput) {
    await customerService.getById(input.customerId);
    await orderStatusService.getById(input.statusId);
    const order = await prisma.order.create({
      data: {
        ...input,
        estimatedDelivery: input.estimatedDelivery ?? deliveryService.estimateWithoutRestock().estimatedDelivery,
      },
      include: orderDetails,
    });
    await orderTrackingService.reportNewOrder(order);
    return order;
  }

  // The customer places an order with all its parts at once (FR27, Order Custom Product steps 7-8).
  // The order starts at 'processed', the first status of the webshop's flow, is reported to the Control Tower,
  // and then goes to the warehouse, which takes each part out of stock or orders it from Hong Kong.
  async place({ customerId, paymentMethod, parts, deliveryAddress }: PlaceOrderInput) {
    await customerService.getById(customerId);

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

    const processed = await orderStatusService.getByLabel(ORDER_STATUS.processed);
    // Asked before the warehouse takes the order out of stock, so the estimate sees the stock the customer saw
    const estimatedDelivery = await this.estimateDelivery(parts);
    const priceCents = parts.reduce((sum, { quantity }, index) => sum + products[index].priceCents * quantity, 0);

    // One nested create, so the order is saved with all its parts, texts and images or not at all
    const order = await prisma.order.create({
      data: {
        customerId,
        paymentMethod,
        priceCents,
        statusId: processed.id,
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

    // The Control Tower first: the warehouse reports its status changes to the Control Tower's order with this id
    await orderTrackingService.reportNewOrder(order);
    await warehouseOrderService.send(order.id, order.orderParts);
    return order;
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
  async update(id: number, { delayReason, ...input }: UpdateOrderWithDelayInput) {
    const order = await this.getById(id);
    if (input.statusId !== undefined) await orderStatusService.getById(input.statusId);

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
    return updated;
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
    return prisma.order.update({ where: { id }, data: { statusId: received.id }, include: orderDetails });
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
    return this.getById(id);
  }
}

export const orderService = new OrderService();

import { prisma } from '../lib/prisma.js';
import { parcelFor } from '../lib/parcel.js';
import { HttpError } from '../middleware/errorHandling.js';
import { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';
import { stockService } from './StockService.js';

const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:3000/dhl';
const REQUEST_TIMEOUT_MS = 5000;

// New orders are 'Received' in the warehouse; the chain is Received → Picking → Packed → Ready for pickup
const RECEIVED_STATUS_LABEL = 'Received';
// The last status of the chain: only then is the order passed on to DHL
const READY_FOR_PICKUP_LABEL = 'Ready for pickup';
// The webshop's last status: it has told the Control Tower about this one when it sends the order here
const WEBSHOP_LAST_STATUS_LABEL = 'processed';
// The first step after Received: an order that was waiting for stock starts here once the stock arrived
const PICKING_STATUS_LABEL = 'Picking';
// Next to Received the only status an order can have while it waits for stock
const DELAYED_STATUS_LABEL = 'Delayed';
const DHL_ROUTE = 'warehouse - PRINTZ';

// The Control Tower keeps the history of every order, the warehouse sends it its status changes
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const WAREHOUSE_ORGANIZATION = 'Warehouse';

export class OrderService {
  // Get all orders, each with its status and parts
  async getAll(pagination: PaginationQuery) {
    return prisma.order.findMany({
      include: { status: true, parts: true },
      orderBy: { id: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });
  }

  // Get one order with its status and parts
  async getById(id: number) {
    const order = await prisma.order.findUnique({
      where: { id: id },
      include: { status: true, parts: true },
    });

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    return order;
  }

  // Create a new order with its parts and take them out of stock; parts the stock doesn't cover, or that leave the stock
  // below its re-order threshold, are reordered through the Control Tower.
  // The order goes to DHL later, when it reaches Ready for pickup
  async create(input: CreateOrderInput) {
    const existingOrder = await prisma.order.findUnique({
      where: { id: input.id },
    });

    if (existingOrder) {
      throw new HttpError(409, 'An order with this GFU order id already exists');
    }

    const partIds = input.parts.map((part) => part.id);
    if (new Set(partIds).size !== partIds.length) {
      throw new HttpError(400, 'Each order part can be in the order only once');
    }

    const existingPart = await prisma.orderPart.findFirst({
      where: { id: { in: partIds } },
    });

    if (existingPart) {
      throw new HttpError(409, `Order part ${existingPart.id} already belongs to an order`);
    }

    // Throws a 404 error if one of the SKUs is unknown, before anything is saved
    for (const part of input.parts) {
      await stockService.getBySku(part.sku);
    }
    const receivedStatus = await this.getStatusByLabel(RECEIVED_STATUS_LABEL);

    const order = await prisma.order.create({
      data: { id: input.id, customerType: input.customerType, statusId: receivedStatus.id, parts: { create: input.parts } },
      include: { status: true, parts: true },
    });

    // The stock before this order, to see which products it takes to or below their re-order threshold
    const stockBefore = await prisma.stock.findMany({ where: { sku: { in: input.parts.map((part) => part.sku) } } });

    // Take each part out of stock only if the stock covers it; checking and subtracting
    // in one update stops two orders at the same time from both taking the same stock
    // A part the stock doesn't cover is reordered in full and waits for the purchase order, which gets this order's id.
    // After that every product below its re-order threshold is reordered up to the threshold; that purchase order has
    // no order id, as no customer waits for it.
    const partsWithoutStock = [];
    const reorders: { sku: string; quantity: number; orderId: number; shortfall: number }[] = [];
    for (const part of input.parts) {
      const taken = await prisma.stock.updateMany({
        where: { sku: part.sku, quantity: { gte: part.quantity } },
        data: { quantity: { decrement: part.quantity } },
      });
      if (taken.count === 0) {
        partsWithoutStock.push(part);
        const { quantity } = await stockService.getBySku(part.sku);
        reorders.push({ sku: part.sku, quantity: part.quantity, orderId: order.id, shortfall: part.quantity - quantity });
      }
    }

    // Parts the stock doesn't cover wait until the purchase order arrives (see continueWaitingOrders)
    if (partsWithoutStock.length > 0) {
      await prisma.orderPart.updateMany({
        where: { id: { in: partsWithoutStock.map((part) => part.id) } },
        data: { inStock: false },
      });
    }

    // The Control Tower then shows that the warehouse has the order. Before the reorders, so it is also sent when one
    // of those fails. The order is already saved, so a Control Tower that is down or doesn't know it is only logged
    try {
      await this.sendStatusChange(order.id, WEBSHOP_LAST_STATUS_LABEL, receivedStatus.label, receivedStatus.delay);
    } catch (error) {
      console.error(`Order ${order.id} was saved, but the Control Tower was not told that it is ${RECEIVED_STATUS_LABEL}:`, error);
    }

    // The order is saved first, so if the Control Tower cannot be reached the request fails but the order stays
    try {
      for (const reorder of reorders) {
        await this.reorderStock(reorder);
      }
      // Each product once, also when the order has it in two parts
      for (const sku of new Set(input.parts.map((part) => part.sku))) {
        await stockService.reorderIfLow(sku);
      }
    } catch {
      throw new HttpError(502, `Order ${order.id} was saved, but its stock could not be reordered through the Control Tower`);
    }

    // Then a task for every product the order took to or below its re-order threshold, after the reorders so it
    // can name the purchase order. The order is saved, so a Control Tower that cannot be reached is only logged
    for (const { sku, quantity } of stockBefore) {
      try {
        await stockService.reportThresholdCrossed(sku, quantity);
      } catch (error) {
        console.error(`Order ${order.id} took ${sku} to its re-order threshold, but the Control Tower got no task for it:`, error);
      }
    }

    return this.getById(order.id);
  }

  // Called when stock of a SKU arrives: the waiting parts take it, B2B orders before B2C orders (US-014,
  // 'B2B' sorts before 'B2C'), then oldest order first
  // An order that has all its parts in stock again starts the warehouse flow at Picking
  // Returns the ids of those orders
  async continueWaitingOrders(sku: string) {
    const waitingParts = await prisma.orderPart.findMany({
      where: { sku: sku, inStock: false },
      orderBy: [{ order: { customerType: 'asc' } }, { orderId: 'asc' }, { id: 'asc' }],
    });

    const startedOrders: number[] = [];
    for (const part of waitingParts) {
      const taken = await prisma.stock.updateMany({
        where: { sku: part.sku, quantity: { gte: part.quantity } },
        data: { quantity: { decrement: part.quantity } },
      });
      if (taken.count === 0) {
        continue;
      }
      await prisma.orderPart.update({ where: { id: part.id }, data: { inStock: true } });

      const stillWaiting = await prisma.orderPart.count({ where: { orderId: part.orderId, inStock: false } });
      const order = await this.getById(part.orderId);
      if (stillWaiting === 0 && order.status.label === RECEIVED_STATUS_LABEL) {
        const picking = await this.getStatusByLabel(PICKING_STATUS_LABEL);
        try {
          await this.changeStatus(order.id, picking.id);
        } catch {
          throw new HttpError(502, `Order ${order.id} has its stock now, but the Control Tower did not accept the move to ${PICKING_STATUS_LABEL}`);
        }
        startedOrders.push(order.id);
      }
    }
    return startedOrders;
  }

  // Ship the order from the warehouse to PRINTZ; DHL starts every new order at its own initial status.
  // The shipment is fragile when at least one of its products is
  async sendToDhl(gfuOrderId: number, parts: { sku: string; quantity: number }[]) {
    const fragileProducts = await prisma.stock.count({ where: { sku: { in: parts.map((part) => part.sku) }, fragile: true } });
    const products = parts.reduce((sum, part) => sum + part.quantity, 0);
    await this.postJson(`${DHL_SERVICE_URL}/orders`, {
      gfuOrderId: gfuOrderId,
      route: DHL_ROUTE,
      ...parcelFor(products),
      fragile: fragileProducts > 0,
    });
  }

  // Not enough stock: the Control Tower starts the Reorder stock flow and sends the purchase order to Hong Kong.
  // orderId is the customer order that waits for it, and shortfall how many that order is short (US-026)
  async reorderStock(reorder: { sku: string; quantity: number; orderId: number; shortfall: number }) {
    await this.postJson(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders`, reorder);
  }

  async postJson(url: string, body: unknown) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return this.readData(response, `POST ${url}`);
  }

  // Every service answers { meta, data } on success and { meta, error: { message } } on failure
  async readData<T>(response: Response, request: string): Promise<T> {
    const body = (await response.json()) as { data?: T; error?: { message: string } };

    if (!response.ok || body.data === undefined) {
      throw new Error(`${request} failed (${response.status}): ${body.error?.message ?? 'no data in response'}`);
    }

    return body.data;
  }

  // Change the status of an order and let the Control Tower know, with the delay of the new status.
  // When the order reaches Ready for pickup, it is passed on to DHL
  async changeStatus(id: number, statusId: number) {
    const order = await this.getById(id);
    const newStatus = await this.getStatusById(statusId);
    // Otherwise choosing Delayed twice would add its delay twice
    if (newStatus.id === order.statusId) {
      throw new HttpError(409, `The order is already '${newStatus.label}'`);
    }

    // An order can't be picked or shipped before all its products are in stock
    const waitsForStock = order.parts.some((part) => !part.inStock);
    if (waitsForStock && ![RECEIVED_STATUS_LABEL, DELAYED_STATUS_LABEL].includes(newStatus.label)) {
      throw new HttpError(409, `This order waits for stock, so it can't go to ${newStatus.label} yet`);
    }

    const updated = await prisma.order.update({
      where: { id: id },
      data: { statusId: statusId },
      include: { status: true, parts: true },
    });

    await this.sendStatusChange(updated.id, order.status.label, updated.status.label, updated.status.delay);
    if (updated.status.label === READY_FOR_PICKUP_LABEL) {
      await this.sendToDhl(updated.id, updated.parts);
    }
    return updated;
  }

  // Get all order statuses
  async getStatuses() {
    return prisma.orderStatus.findMany({
      orderBy: { id: 'asc' },
    });
  }

  // Throws a 500 error if the status is missing; the seed always creates it
  async getStatusByLabel(label: string) {
    const status = await prisma.orderStatus.findUnique({
      where: { label: label },
    });

    if (!status) {
      throw new HttpError(500, `Order status '${label}' is missing`);
    }

    return status;
  }

  // Throws a 404 error if the status does not exist
  async getStatusById(statusId: number) {
    const status = await prisma.orderStatus.findUnique({
      where: { id: statusId },
    });

    if (!status) {
      throw new HttpError(404, 'Status not found');
    }

    return status;
  }

  // The Control Tower adds the delay to the order's expected delivery date
  private async sendStatusChange(orderId: number, lastStatus: string, newStatus: string, delayDays: number) {
    const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, author: WAREHOUSE_ORGANIZATION, lastStatus, newStatus, delayDays }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Control Tower rejected the status change of order ${orderId} (${res.status})`);
    }
  }
}

export const orderService = new OrderService();
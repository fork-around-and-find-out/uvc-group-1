import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { CreateOrderInput, PaginationQuery } from '../validation/schemas.js';
import { stockService } from './StockService.js';

const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:3000/dhl';
const HONG_KONG_SERVICE_URL = process.env.HONG_KONG_SERVICE_URL || 'http://localhost:3000/hong-kong';
const REQUEST_TIMEOUT_MS = 5000;

// New orders are 'Received' in the warehouse
const RECEIVED_STATUS_LABEL = 'Received';
const DHL_ROUTE = 'warehouse - PRINTZ';

// DHL needs a weight and dimensions; the warehouse does not track them, so they are made up
const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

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

  // Create a new order with its parts. When the stock covers every part the order is shipped with DHL,
  // otherwise the parts that are short are ordered from Hong Kong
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
      data: { id: input.id, statusId: receivedStatus.id, parts: { create: input.parts } },
      include: { status: true, parts: true },
    });

    // Take each part out of stock only if the stock covers it; checking and subtracting
    // in one update stops two orders at the same time from both taking the same stock
    const shortParts = [];
    for (const part of input.parts) {
      const taken = await prisma.stock.updateMany({
        where: { sku: part.sku, quantity: { gte: part.quantity } },
        data: { quantity: { decrement: part.quantity } },
      });
      if (taken.count === 0) {
        shortParts.push(part);
      }
    }

    // The order stays in the warehouse even if the other service cannot be reached
    try {
      if (shortParts.length === 0) {
        await this.sendToDhl(order.id);
      }
      for (const part of shortParts) {
        await this.sendToHongKong(order.id, part.sku, part.quantity);
      }
    } catch (error) {
      console.error(`Order ${order.id} was created, but could not be passed on:`, error);
    }

    return order;
  }

  // Ship the order from the warehouse to PRINTZ; DHL starts every new order at its own initial status
  async sendToDhl(gfuOrderId: number) {
    await this.postJson(`${DHL_SERVICE_URL}/orders`, {
      gfuOrderId: gfuOrderId,
      route: DHL_ROUTE,
      weightGrams: randomInt(100, 5000),
      heightMillimeters: randomInt(50, 1000),
      widthMillimeters: randomInt(50, 1000),
      depthMillimeters: randomInt(50, 1000),
    });
  }

  // Order the full quantity of the order from Hong Kong
  async sendToHongKong(gfuOrderId: number, sku: string, quantity: number) {
    const statuses = await this.getJson<{ id: number; label: string }[]>(`${HONG_KONG_SERVICE_URL}/statuses`);
    const received = statuses.find((status) => status.label === RECEIVED_STATUS_LABEL);

    if (!received) {
      throw new Error(`Hong Kong service has no '${RECEIVED_STATUS_LABEL}' status`);
    }

    await this.postJson(`${HONG_KONG_SERVICE_URL}/orders`, {
      gfuOrderId: gfuOrderId,
      statusId: received.id,
      sku: sku,
      quantity: quantity,
    });
  }

  async getJson<T>(url: string): Promise<T> {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    return this.readData<T>(response, `GET ${url}`);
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

  // Change the status of an order and let the Control Tower know, with any delay
  async changeStatus(id: number, statusId: number, delayDays = 0) {
    const order = await this.getById(id);
    await this.checkStatusExists(statusId);

    const updated = await prisma.order.update({
      where: { id: id },
      data: { statusId: statusId },
      include: { status: true, parts: true },
    });

    await this.sendStatusChange(updated.id, order.status.label, updated.status.label);
    if (delayDays > 0) {
      await this.addDelay(updated.id, delayDays);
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
  async checkStatusExists(statusId: number) {
    const status = await prisma.orderStatus.findUnique({
      where: { id: statusId },
    });

    if (!status) {
      throw new HttpError(404, 'Status not found');
    }
  }

  private async sendStatusChange(orderId: number, lastStatus: string, newStatus: string) {
    const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, author: WAREHOUSE_ORGANIZATION, lastStatus, newStatus }),
    });
    if (!res.ok) {
      throw new Error(`Control Tower rejected the status change of order ${orderId} (${res.status})`);
    }
  }

  // Adds the delay to the order's expected delivery date in the Control Tower
  private async addDelay(orderId: number, delayDays: number) {
    const orderRes = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${orderId}`);
    if (!orderRes.ok) {
      throw new Error(`Control Tower could not find order ${orderId} to add the delay to (${orderRes.status})`);
    }

    const body = await orderRes.json() as { data: { estimatedDeliveryTime: string } };
    const deliveryDate = new Date(body.data.estimatedDeliveryTime);
    deliveryDate.setDate(deliveryDate.getDate() + delayDays);

    const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimatedDeliveryTime: deliveryDate.toISOString() }),
    });
    if (!res.ok) {
      throw new Error(`Control Tower rejected the delay of order ${orderId} (${res.status})`);
    }
  }
}

export const orderService = new OrderService();
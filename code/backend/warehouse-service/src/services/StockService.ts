import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { PaginationQuery, StockThresholdInput } from '../validation/schemas.js';

// The Control Tower starts the Reorder stock flow and sends the purchase order to Hong Kong
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const REQUEST_TIMEOUT_MS = 5000;
// The status a purchase order gets once the warehouse has it
const RECEIVED_STATUS = 'Received';

export class StockService {
  // Get all stock items
  async getAll(pagination: PaginationQuery) {
    return prisma.stock.findMany({
      orderBy: { sku: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });
  }

  // Get one stock item by its SKU
  async getBySku(sku: string) {
    const item = await prisma.stock.findUnique({
      where: { sku },
    });

    if (!item) {
      throw new HttpError(404, 'Stock item not found');
    }

    return item;
  }

  // The re-order threshold, set by the CEO in the Control Tower. When the stock is below the new threshold,
  // the missing units are reordered through the Control Tower.
  async setThreshold(sku: string, { threshold }: StockThresholdInput) {
    await this.getBySku(sku);
    const item = await prisma.stock.update({ where: { sku }, data: { threshold } });

    // The threshold stays saved even if the Control Tower cannot be reached
    try {
      await this.reorderIfLow(sku);
    } catch (error) {
      console.error(`The threshold of ${sku} was saved, but its stock could not be reordered:`, error);
    }

    return item;
  }

  // Reorders a product whose stock is below its re-order threshold, up to the threshold. What is already on its way
  // from Hong Kong counts too, except what waiting orders will take of it, so nothing is ordered twice.
  async reorderIfLow(sku: string) {
    const { quantity, threshold } = await this.getBySku(sku);
    if (quantity >= threshold) return;

    const waiting = await prisma.orderPart.aggregate({ where: { sku, inStock: false }, _sum: { quantity: true } });
    const waitingQuantity = waiting._sum.quantity ?? 0;
    const missing = threshold - quantity - (await this.getQuantityOnItsWay(sku)) + waitingQuantity;
    if (missing > 0) await this.reorder(sku, missing);
  }

  // The units of a product in the purchase orders the warehouse hasn't received yet, from the Control Tower
  private async getQuantityOnItsWay(sku: string) {
    const url = `${CONTROL_TOWER_SERVICE_URL}/purchase-orders`;
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`GET ${url} failed (${response.status})`);
    }
    const { data } = (await response.json()) as { data: { sku: string; quantity: number; status: string | null }[] };
    return data
      .filter((purchaseOrder) => purchaseOrder.sku === sku && purchaseOrder.status !== RECEIVED_STATUS)
      .reduce((sum, purchaseOrder) => sum + purchaseOrder.quantity, 0);
  }

  // Asks the Control Tower for a task when a stock change took a product from above its re-order threshold to at or
  // below it. Only the change that crosses the threshold does, the others remain untouched
  async reportThresholdCrossed(sku: string, quantityBefore: number) {
    const { quantity, threshold } = await this.getBySku(sku);
    if (quantityBefore <= threshold || quantity > threshold) return;

    const response = await fetch(`${CONTROL_TOWER_SERVICE_URL}/stock-tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, quantity, threshold }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`POST ${CONTROL_TOWER_SERVICE_URL}/stock-tasks failed (${response.status})`);
    }
  }

  private async reorder(sku: string, quantity: number) {
    const response = await fetch(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, quantity }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`POST ${CONTROL_TOWER_SERVICE_URL}/purchase-orders failed (${response.status})`);
    }
  }
}

export const stockService = new StockService();

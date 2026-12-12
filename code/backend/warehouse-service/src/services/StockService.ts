import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { PaginationQuery, StockThresholdInput } from '../validation/schemas.js';

// The Control Tower starts the Reorder stock flow and sends the purchase order to Hong Kong
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const REQUEST_TIMEOUT_MS = 5000;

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
      where: { sku: sku },
    });

    if (!item) {
      throw new HttpError(404, 'Stock item not found');
    }

    return item;
  }

  // The re-order threshold, set by the CEO in the Control Tower. When the new threshold puts a product
  // that was above its old one below it, the missing units are reordered through the Control Tower.
  // A product that was already below its threshold is not reordered again, so saving twice orders once.
  async setThreshold(sku: string, { threshold }: StockThresholdInput) {
    const before = await this.getBySku(sku);
    const item = await prisma.stock.update({ where: { sku }, data: { threshold } });

    const wasBelow = before.quantity < before.threshold;
    const isBelow = item.quantity < item.threshold;
    if (isBelow && !wasBelow) {
      // The threshold stays saved even if the Control Tower cannot be reached
      try {
        await this.reorder(sku, item.threshold - item.quantity);
      } catch (error) {
        console.error(`The threshold of ${sku} was saved, but its stock could not be reordered:`, error);
      }
    }

    return item;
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

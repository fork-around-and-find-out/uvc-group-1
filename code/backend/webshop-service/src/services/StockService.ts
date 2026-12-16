import { config } from '../config.js';

// The Warehouse service owns stock levels (FR24); the webshop only reads them
const WAREHOUSE_SERVICE_URL = config.warehouseServiceUrl;
// A slow warehouse shouldn't hold up the webshop
const TIMEOUT_MS = 2000;

export interface StockLevel {
  quantity: number;
  // At or below this the product is low on stock; null when the warehouse has set none
  threshold: number | null;
}

// Warn once when the warehouse goes down instead of once per product
let warehouseDown = false;

export class StockService {
  // Reads GET /stock/:sku → { data: { sku, quantity, threshold } } from the Warehouse service.
  // Returns null when the warehouse can't be reached or doesn't know the SKU, so the webshop keeps working without it.
  async getLevel(sku: string): Promise<StockLevel | null> {
    try {
      const res = await fetch(`${WAREHOUSE_SERVICE_URL}/stock/${encodeURIComponent(sku)}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`status ${res.status}`);

      const body = await res.json() as { data?: { quantity?: unknown; threshold?: unknown } };
      const { quantity, threshold } = body.data ?? {};
      if (typeof quantity !== 'number') throw new Error('response has no stock quantity');

      warehouseDown = false;
      return { quantity, threshold: typeof threshold === 'number' ? threshold : null };
    } catch (err) {
      if (!warehouseDown) {
        const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
        console.warn(`Warehouse service at ${WAREHOUSE_SERVICE_URL} unavailable (${reason}); stock is shown as unknown`);
        warehouseDown = true;
      }
      return null;
    }
  }
}

export const stockService = new StockService();

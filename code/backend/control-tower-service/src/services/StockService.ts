import { HttpError } from '../middleware/errorHandling.js';
import type { StockThresholdInput } from '../validation/schemas.js';
import { config } from '../config.js';

// The warehouse keeps the stock of every product, with its re-order threshold
const WAREHOUSE_SERVICE_URL = config.warehouseServiceUrl;
const TIMEOUT_MS = 2000;

export interface StockItem {
  sku: string;
  quantity: number;
  threshold: number;
}

// The CEO sees each product's stock level and sets its re-order threshold here. Both are stored in the
// warehouse, so the Control Tower passes the requests on instead of keeping a copy that could go stale.
export class StockService {
  async getAll() {
    return this.requestWarehouse<StockItem[]>('GET', '/stock');
  }

  async setThreshold(sku: string, { threshold }: StockThresholdInput) {
    return this.requestWarehouse<StockItem>('PATCH', `/stock/${encodeURIComponent(sku)}`, { threshold });
  }

  // A refusal from the warehouse (e.g. 404 for an unknown SKU) is passed on with its own message;
  // a warehouse that can't be reached is a 502
  private async requestWarehouse<T>(method: 'GET' | 'PATCH', path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${WAREHOUSE_SERVICE_URL}${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      console.warn(`The warehouse at ${WAREHOUSE_SERVICE_URL} could not be reached`, error);
      throw new HttpError(502, 'The warehouse could not be reached');
    }

    // Every service answers { meta, data } on success and { meta, error: { message } } on failure
    const json = (await res.json().catch(() => undefined)) as { data?: T; error?: { message?: string } } | undefined;
    if (!res.ok) {
      if (res.status < 500) throw new HttpError(res.status, json?.error?.message ?? `The warehouse answered ${res.status}`);
      throw new HttpError(502, `The warehouse answered ${res.status}`);
    }
    return json?.data as T;
  }
}

// The PRINTZ service owns the production orders; the webshop only reads them (US-012)
const PRINTZ_SERVICE_URL = process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005';
// A slow PRINTZ shouldn't hold up the webshop
const TIMEOUT_MS = 2000;

// The part of a PRINTZ production order (GET /orders) that the webshop shows
export interface ProductionOrder {
  id: number;
  gfuOrderId: number;
  sku: string;
  statusId: number;
  status: { id: number; label: string; description: string };
}

// Warn once when PRINTZ goes down instead of once per request
let printzDown = false;

export class PrintzService {
  // Reads GET /orders?gfuOrderId= → { data: ProductionOrder[] } from the PRINTZ service.
  // Returns null when PRINTZ can't be reached, so the customer order can still be shown without them.
  async getProductionOrders(gfuOrderId: number): Promise<ProductionOrder[] | null> {
    try {
      const res = await fetch(`${PRINTZ_SERVICE_URL}/orders?gfuOrderId=${gfuOrderId}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);

      const body = await res.json() as { data?: unknown };
      if (!Array.isArray(body.data)) throw new Error('response has no list of production orders');

      printzDown = false;
      return body.data as ProductionOrder[];
    } catch (err) {
      if (!printzDown) {
        const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
        console.warn(`PRINTZ service at ${PRINTZ_SERVICE_URL} unavailable (${reason}); production orders are shown as unknown`);
        printzDown = true;
      }
      return null;
    }
  }
}

export const printzService = new PrintzService();

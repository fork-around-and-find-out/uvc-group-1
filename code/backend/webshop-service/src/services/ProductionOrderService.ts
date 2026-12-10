const PRINTZ_SERVICE_URL = process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005';
const TIMEOUT_MS = 2000;

export interface ProductionOrder {
  id: number;
  gfuOrderId: number;
  sku: string;
  statusId: number;
  status: { id: number; label: string; description: string };
}

let printzDown = false;

export class ProductionOrderService {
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

export const productionOrderService = new ProductionOrderService();

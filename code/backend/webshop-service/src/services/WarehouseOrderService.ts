// The Warehouse service takes each part of a placed order out of stock, or orders it from Hong Kong (Order Custom Product, step 8)
const WAREHOUSE_SERVICE_URL = process.env.WAREHOUSE_SERVICE_URL || 'http://localhost:4003';
// The warehouse passes the order on to DHL or Hong Kong before it answers, each with its own 5-second limit
const TIMEOUT_MS = 15000;

export interface WarehouseOrderPart {
  // The webshop's order part id
  id: number;
  sku: string;
  quantity: number;
}

export class WarehouseOrderService {
  // POST /orders { id: GFU order id, customerType, parts: [{ id: order part id, sku, quantity }] } on the warehouse.
  // The customer type ('B2B' or 'B2C') lets B2B orders take arriving stock first (US-014).
  // The order is already saved in the webshop, so a warehouse that can't be reached or refuses it is logged, not thrown.
  async send(gfuOrderId: number, parts: WarehouseOrderPart[], customerType: string) {
    try {
      const res = await fetch(`${WAREHOUSE_SERVICE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: gfuOrderId,
          customerType,
          parts: parts.map(({ id, sku, quantity }) => ({ id, sku, quantity })),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        // Every service answers { meta, error: { message } } on failure
        const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new Error(`status ${res.status}: ${body?.error?.message ?? 'no error message'}`);
      }
    } catch (err) {
      console.error(`Order ${gfuOrderId} was saved, but the warehouse at ${WAREHOUSE_SERVICE_URL} did not take it:`, err);
    }
  }
}

export const warehouseOrderService = new WarehouseOrderService();

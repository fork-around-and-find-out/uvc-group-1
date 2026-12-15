// PRINTZ prints the products of an order. The webshop creates the order there and reads it back to show its status.
const PRINTZ_SERVICE_URL = process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005';
const TIMEOUT_MS = 2000;

export interface ProductionOrder {
  id: number;
  gfuOrderId: number;
  sku: string;
  statusId: number;
  status: { id: number; label: string; description: string };
}

// What the webshop needs of an order part to choose the SKU it sends to PRINTZ
export interface ProductionOrderPart {
  sku: string;
  product: { customizable: boolean };
}

let printzDown = false;

export class ProductionOrderService {
  // The order's production orders at PRINTZ, or null when PRINTZ can't be reached
  async getProductionOrders(gfuOrderId: number): Promise<ProductionOrder[] | null> {
    try {
      const orders = await this.fetchProductionOrders(gfuOrderId);
      printzDown = false;
      return orders;
    } catch (err) {
      if (!printzDown) {
        console.warn(`PRINTZ service at ${PRINTZ_SERVICE_URL} unavailable (${reasonOf(err)}); production orders are shown as unknown`);
        printzDown = true;
      }
      return null;
    }
  }

  // POST /orders { gfuOrderId, sku } on PRINTZ, once the order is handed over ('processed').
  // - One PRINTZ order per webshop order. The PRINTZ page lists every product of the webshop order under it, and
  //   DHL hands the order over to PRINTZ by looking it up by its GFU order id.
  // - Every order gets one, ready-made products too: the warehouse ships every order to PRINTZ.
  // - PRINTZ takes one SKU: the first personalised product's, or the first product's when nothing is personalised.
  // - It is skipped when PRINTZ already has an order for it, so it is never created twice.
  // - US-014: it gets the customer type and the order date, so PRINTZ produces B2B orders first, then the oldest.
  // The order is already saved in the webshop, so a PRINTZ that can't be reached or refuses it is logged, not thrown.
  async send(gfuOrderId: number, parts: ProductionOrderPart[], customerType: string, orderedAt: Date) {
    try {
      const sku = (parts.find((part) => part.product.customizable) ?? parts[0])?.sku;
      if (!sku) throw new Error('the order has no products');
      if ((await this.fetchProductionOrders(gfuOrderId)).length > 0) return;

      const res = await fetch(`${PRINTZ_SERVICE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gfuOrderId, sku, customerType, orderedAt }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        // Every service answers { meta, error: { message } } on failure
        const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new Error(`status ${res.status}: ${body?.error?.message ?? 'no error message'}`);
      }
    } catch (err) {
      console.error(`Order ${gfuOrderId} was saved, but PRINTZ at ${PRINTZ_SERVICE_URL} did not get its production order (${reasonOf(err)})`);
    }
  }

  // GET /orders?gfuOrderId= on PRINTZ; throws when PRINTZ can't be reached or answers something else than a list
  private async fetchProductionOrders(gfuOrderId: number): Promise<ProductionOrder[]> {
    const res = await fetch(`${PRINTZ_SERVICE_URL}/orders?gfuOrderId=${gfuOrderId}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);

    const body = await res.json() as { data?: unknown };
    if (!Array.isArray(body.data)) throw new Error('response has no list of production orders');
    return body.data as ProductionOrder[];
  }
}

// "ECONNREFUSED" when the service isn't running, otherwise the error's message
function reasonOf(err: unknown) {
  return err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : String(err);
}

export const productionOrderService = new ProductionOrderService();

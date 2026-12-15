import { cetTimestamp } from '../lib/dates.js';

const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// Only used on Ready for pickup, to hand the order to DHL as a normal DHL order
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
const TIMEOUT_MS = 2000;
// Hong Kong's name in the Control Tower seed, spelled exactly the same
const HONG_KONG_ORGANIZATION = 'Hong Kong';
// The DHL route from Hong Kong to the warehouse
const DHL_ROUTE = 'Hong Kong - warehouse';
// What one product weighs on average, packaging included
const GRAMS_PER_PRODUCT = 250;

export class StatusUpdateService {
  // Sends a purchase order's status to the Control Tower, with the time in CET.
  // A service that can't be reached only gets a warning in the log; the status change itself still counts.
  async report(gfuOrderId: number, status: string, delayDays: number, expectedArrival: string | null) {
    const changedAt = cetTimestamp();
    await this.post(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${gfuOrderId}/status`, {
      author: HONG_KONG_ORGANIZATION,
      status,
      delayDays,
      changedAt,
      expectedArrival,
    });
  }

  // On the last status Hong Kong hands the order to DHL, which ships it to the warehouse.
  // Hong Kong doesn't track weight or size, so it sends a standard pallet with an average weight per product.
  // Fragile comes from the order's SKU in Hong Kong's stock.
  async passToDhl(gfuOrderId: number, quantity: number, fragile: boolean) {
    // Going back a status and choosing the last one again doesn't book a second shipment
    if (await this.isBooked(gfuOrderId)) return;
    await this.post(`${DHL_SERVICE_URL}/orders`, {
      gfuOrderId: gfuOrderId,
      route: DHL_ROUTE,
      fragile: fragile,
      weightGrams: quantity * GRAMS_PER_PRODUCT,
      heightMillimeters: 1000,
      widthMillimeters: 800,
      depthMillimeters: 1200,
    });
  }

  // Whether DHL already has a shipment for this order; false when DHL can't be reached
  private async isBooked(gfuOrderId: number) {
    try {
      const query = new URLSearchParams({ route: DHL_ROUTE, gfuOrderId: String(gfuOrderId) });
      const res = await fetch(`${DHL_SERVICE_URL}/orders?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = (await res.json()) as { data?: unknown[] };
      return res.ok && body.data !== undefined && body.data.length > 0;
    } catch {
      return false;
    }
  }

  // Sends an exception to the Control Tower, with the expected arrival that includes its delay
  async reportException(
    gfuOrderId: number,
    exception: { type: string; description: string; delayDays: number; reportedAt: string },
    expectedArrival: string | null
  ) {
    const body = {
      type: exception.type,
      description: exception.description,
      delayDays: exception.delayDays,
      reportedAt: exception.reportedAt,
      expectedArrival: expectedArrival,
    };
    await this.post(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${gfuOrderId}/exceptions`, body);
  }

  private async post(url: string, body: object) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`Update could not be sent to ${url}: it answered ${res.status}`);
      }
    } catch (error) {
      console.warn(`Update could not be sent to ${url}`, error);
    }
  }
}

export const statusUpdateService = new StatusUpdateService();

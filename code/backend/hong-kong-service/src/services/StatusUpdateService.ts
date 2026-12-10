import { cetTimestamp } from '../lib/dates.js';

const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
const TIMEOUT_MS = 2000;
// Hong Kong's name in the Control Tower seed, spelled exactly the same
const HONG_KONG_ORGANIZATION = 'Hong Kong';
// The DHL route from Hong Kong to the warehouse
const DHL_ROUTE = 'Hong Kong - warehouse';

export class StatusUpdateService {
  // Sends a purchase order's status to the Control Tower and to DHL, with the same CET time.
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
    await this.post(`${DHL_SERVICE_URL}/purchase-order-updates`, { gfuOrderId, status, changedAt, expectedArrival });
  }

  // On the last status Hong Kong hands the order to DHL, which ships it to the warehouse.
  // Hong Kong doesn't track weight or size, so it sends one standard pallet.
  async passToDhl(gfuOrderId: number) {
    await this.post(`${DHL_SERVICE_URL}/orders`, {
      gfuOrderId: gfuOrderId,
      route: DHL_ROUTE,
      weightGrams: 250000,
      heightMillimeters: 1000,
      widthMillimeters: 800,
      depthMillimeters: 1200,
    });
  }

  // Sends an exception to the Control Tower and to DHL, with the expected arrival that includes its delay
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
    await this.post(`${DHL_SERVICE_URL}/purchase-order-exceptions`, { gfuOrderId: gfuOrderId, ...body });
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

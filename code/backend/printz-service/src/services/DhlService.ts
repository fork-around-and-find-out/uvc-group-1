// The DHL service owns shipment data (status, expected delivery date, delays); PRINTZ only reads it
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
// A slow DHL service shouldn't hold up PRINTZ
const TIMEOUT_MS = 2000;

// Blank items travel on this route leg from the warehouse to PRINTZ (see the DHL seed)
export const BLANK_ITEMS_ROUTE = 'warehouse - PRINTZ';

// The part of a DHL order (GET /orders) that PRINTZ uses
export interface DhlShipment {
  id: number;
  printzOrderId: number | null;
  expectedDeliveryDate: string | null;
  reportedDelayDays: number;
  delayReason: string | null;
  orderStatus: { id: number; label: string; description: string };
}

// Warn once when DHL goes down instead of once per request
let dhlDown = false;

export class DhlService {
  // Reads GET /orders?route=warehouse - PRINTZ[&printzOrderId=] → { data: DhlShipment[] } from the DHL service.
  // Only shipments linked to a production order are returned. Returns null when DHL can't be reached.
  async getBlankItemShipments(printzOrderId?: number): Promise<DhlShipment[] | null> {
    const query = new URLSearchParams({ route: BLANK_ITEMS_ROUTE });
    if (printzOrderId !== undefined) query.set('printzOrderId', String(printzOrderId));

    try {
      const res = await fetch(`${DHL_SERVICE_URL}/orders?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`status ${res.status}`);

      const body = await res.json() as { data?: unknown };
      if (!Array.isArray(body.data)) throw new Error('response has no list of orders');

      dhlDown = false;
      return (body.data as DhlShipment[]).filter((shipment) => shipment.printzOrderId !== null);
    } catch (err) {
      if (!dhlDown) {
        const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
        console.warn(`DHL service at ${DHL_SERVICE_URL} unavailable (${reason}); incoming shipments are shown as unknown`);
        dhlDown = true;
      }
      return null;
    }
  }
}

export const dhlService = new DhlService();

// The DHL service owns shipment data (status, expected delivery date, delays, delivery); PRINTZ reads it
// and confirms the delivery when the blank items arrive
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
// A slow DHL service shouldn't hold up PRINTZ
const TIMEOUT_MS = 2000;

// Blank items travel on this route leg from the warehouse to PRINTZ (see the DHL seed)
export const BLANK_ITEMS_ROUTE = 'warehouse - PRINTZ';

// The part of a DHL order (GET /orders) that PRINTZ uses
export interface DhlShipment {
  id: number;
  route: string;
  printzOrderId: number | null;
  expectedDeliveryDate: string | null;
  reportedDelayDays: number;
  delayReason: string | null;
  deliveredAt: string | null;
  orderStatus: { id: number; label: string; description: string };
}

// A DHL response that DHL itself answered: its status, and its data or error message
export interface DhlReply<T> {
  status: number;
  data?: T;
  errorMessage?: string;
}

// Warn once when DHL goes down instead of once per request
let dhlDown = false;

// Calls the DHL service. Returns null when DHL can't be reached or doesn't answer with its usual JSON body.
async function callDhl<T>(method: 'GET' | 'POST', path: string): Promise<DhlReply<T> | null> {
  try {
    const res = await fetch(`${DHL_SERVICE_URL}${path}`, { method, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await res.json() as { data?: T; error?: { message?: string } };
    if (res.status >= 500) throw new Error(`status ${res.status}`);

    dhlDown = false;
    return { status: res.status, data: body.data, errorMessage: body.error?.message };
  } catch (err) {
    if (!dhlDown) {
      const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
      console.warn(`DHL service at ${DHL_SERVICE_URL} unavailable (${reason}); incoming shipments are shown as unknown`);
      dhlDown = true;
    }
    return null;
  }
}

export class DhlService {
  // Reads GET /orders?route=warehouse - PRINTZ[&printzOrderId=] → { data: DhlShipment[] } from the DHL service.
  // Only shipments linked to a production order are returned. Returns null when DHL can't be reached.
  async getBlankItemShipments(printzOrderId?: number): Promise<DhlShipment[] | null> {
    const query = new URLSearchParams({ route: BLANK_ITEMS_ROUTE });
    if (printzOrderId !== undefined) query.set('printzOrderId', String(printzOrderId));

    const reply = await callDhl<DhlShipment[]>('GET', `/orders?${query}`);
    if (!reply || reply.status !== 200 || !Array.isArray(reply.data)) return null;
    return reply.data.filter((shipment) => shipment.printzOrderId !== null);
  }

  // GET /orders/:id → one DHL order (status 404 if DHL doesn't know it). Returns null when DHL can't be reached.
  async getShipment(id: number): Promise<DhlReply<DhlShipment> | null> {
    return callDhl<DhlShipment>('GET', `/orders/${id}`);
  }

  // POST /orders/:id/delivery → DHL marks the order delivered (status 409 if it can't be). Returns null when DHL can't be reached.
  async confirmDelivery(id: number): Promise<DhlReply<DhlShipment> | null> {
    return callDhl<DhlShipment>('POST', `/orders/${id}/delivery`);
  }
}

export const dhlService = new DhlService();

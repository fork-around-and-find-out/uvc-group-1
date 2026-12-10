const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const DHL_SERVICE_URL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';
const TIMEOUT_MS = 2000;

// The time now in CET (Dutch time) with its offset, e.g. "2026-12-10T13:20:00+01:00"
export function cetTimestamp() {
  // e.g. "2026-12-10 13:20:00 GMT+01:00"
  const dutchTime = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });
  // e.g. "2026-12-10T13:20:00 GMT+01:00"
  const withT = dutchTime.replace(' ', 'T');
  // e.g. "2026-12-10T13:20:00+01:00"
  return withT.replace(' GMT', '');
}

export class StatusUpdateService {
  // Sends a purchase order's status to the Control Tower and to DHL, with the same CET time.
  // A service that can't be reached only gets a warning in the log; the status change itself still counts.
  async report(gfuOrderId: number, status: string) {
    const changedAt = cetTimestamp();
    await this.post(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${gfuOrderId}/status`, { status, changedAt });
    await this.post(`${DHL_SERVICE_URL}/purchase-order-updates`, { gfuOrderId, status, changedAt });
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
        console.warn(`Status update could not be sent to ${url}: it answered ${res.status}`);
      }
    } catch (error) {
      console.warn(`Status update could not be sent to ${url}`, error);
    }
  }
}

export const statusUpdateService = new StatusUpdateService();

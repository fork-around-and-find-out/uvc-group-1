// The warehouse sends its status changes to the Control Tower
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const WAREHOUSE_ORGANIZATION_ID = Number(process.env.WAREHOUSE_ORGANIZATION_ID || 2);

export class ControlTowerService {
  // Only logs a warning when it fails, so the warehouse keeps working without the Control Tower
  async sendStatusChange(gfuOrderId: number, lastStatus: string, newStatus: string) {
    try {
      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/status-changes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: gfuOrderId, author: WAREHOUSE_ORGANIZATION_ID, lastStatus, newStatus }),
      });
      if (!res.ok) {
        console.warn(`Control Tower rejected the status change of order ${gfuOrderId} (${res.status})`);
      }
    } catch {
      console.warn(`Could not reach the Control Tower at ${CONTROL_TOWER_SERVICE_URL}`);
    }
  }
}

export const controlTowerService = new ControlTowerService();
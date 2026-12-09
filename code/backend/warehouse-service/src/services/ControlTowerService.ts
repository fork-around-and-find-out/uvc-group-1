// The warehouse sends its status changes to the Control Tower
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
const WAREHOUSE_ORGANIZATION_ID = Number(process.env.WAREHOUSE_ORGANIZATION_ID || 2);

// both methods only log a warning when they fail
// so that the warehouse keeps working without the control tower
export class ControlTowerService {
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

    // Adds the delay to the order's expected delivery date in the Control Tower
    async addDelay(gfuOrderId: number, delayDays: number) {
        try {
            const orderRes = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${gfuOrderId}`);
            if (!orderRes.ok) {
                console.warn(`Control Tower could not find order ${gfuOrderId} to add the delay to (${orderRes.status})`);
                return;
            }

            const body = await orderRes.json() as { data: { estimatedDeliveryTime: string } };
            const deliveryDate = new Date(body.data.estimatedDeliveryTime);
            deliveryDate.setDate(deliveryDate.getDate() + delayDays);

            const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders/${gfuOrderId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ estimatedDeliveryTime: deliveryDate.toISOString() }),
            });
            if (!res.ok) {
                console.warn(`Control Tower rejected the delay of order ${gfuOrderId} (${res.status})`);
            }
        } catch {
            console.warn(`Could not reach the Control Tower at ${CONTROL_TOWER_SERVICE_URL}`);
        }
    }
}

export const controlTowerService = new ControlTowerService();
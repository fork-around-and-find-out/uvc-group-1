// The webshop tells the Control Tower about each new order
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// A slow Control Tower shouldn't hold up the webshop
const TIMEOUT_MS = 2000;

export interface NewOrder {
  id: number;
  customerId: number;
  estimatedDelivery: Date | null;
}

export class OrderTrackingService {
  // POST /orders at the Control Tower, with the same id as in the webshop. The order starts at the Webshop as CREATED.
  // If the Control Tower can't be reached, the order is still created in the webshop; only a warning is logged.
  async reportNewOrder(order: NewOrder) {
    try {
      const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          customer: order.customerId,
          status: 'CREATED',
          estimatedDeliveryTime: (order.estimatedDelivery ?? new Date()).toISOString(),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
    } catch (err) {
      const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
      console.warn(`Order ${order.id} could not be sent to the Control Tower at ${CONTROL_TOWER_SERVICE_URL} (${reason})`);
    }
  }
}

export const orderTrackingService = new OrderTrackingService();

import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { orderService } from './OrderService.js';
import { stockService } from './StockService.js';
import { config } from '../config.js';

// The Control Tower keeps the purchase orders the warehouse asked for (POST /purchase-orders)
const CONTROL_TOWER_SERVICE_URL = config.controlTowerServiceUrl;
const WAREHOUSE_ORGANIZATION = 'Warehouse';
// The status a purchase order gets once the warehouse has it
const RECEIVED_STATUS = 'Received';
// The status DHL gives it once it brought it to the warehouse
const DELIVERED_STATUS = 'Delivered';

interface PurchaseOrder {
  id: number;
  sku: string;
  quantity: number;
  status: string | null;
  expectedArrival: string | null;
}

export class PurchaseOrderService {
  // The warehouse confirms that a purchase order from Hong Kong arrived: the Control Tower gets 'Received',
  // the full quantity goes into stock, and the orders that were waiting for it continue
  async confirmReception(id: number) {
    const purchaseOrder = await this.getPurchaseOrder(id);
    if (purchaseOrder.status === RECEIVED_STATUS) {
      throw new HttpError(409, 'This purchase order was already received');
    }
    if (purchaseOrder.status !== DELIVERED_STATUS) {
      throw new HttpError(409, 'This purchase order is not here yet: DHL has to deliver it first');
    }
    // Throws a 404 error if the warehouse doesn't stock the SKU
    await stockService.getBySku(purchaseOrder.sku);

    // The Control Tower first, so nothing is added to stock if it doesn't know about the reception
    try {
      await orderService.postJson(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${id}/status`, {
        author: WAREHOUSE_ORGANIZATION,
        status: RECEIVED_STATUS,
        changedAt: new Date().toISOString(),
        delayDays: 0,
        expectedArrival: purchaseOrder.expectedArrival,
      });
    } catch {
      throw new HttpError(502, 'The Control Tower did not accept the reception, nothing was added to stock');
    }

    await prisma.stock.update({
      where: { sku: purchaseOrder.sku },
      data: { quantity: { increment: purchaseOrder.quantity } },
    });
    const startedOrders = await orderService.continueWaitingOrders(purchaseOrder.sku);
    // The stock can still be below its re-order threshold, e.g. because the waiting orders took it.
    // The reception is done, so a Control Tower that cannot be reached is only logged
    try {
      await stockService.reorderIfLow(purchaseOrder.sku);
    } catch (error) {
      console.error(`Purchase order ${id} was received, but ${purchaseOrder.sku} could not be reordered:`, error);
    }

    return {
      purchaseOrderId: id,
      sku: purchaseOrder.sku,
      quantity: purchaseOrder.quantity,
      stock: await stockService.getBySku(purchaseOrder.sku),
      startedOrders: startedOrders,
    };
  }

  // A 404 from the Control Tower becomes a 404 here, anything else a 502
  private async getPurchaseOrder(id: number) {
    let response: Response;
    try {
      response = await fetch(`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/${id}`, { signal: AbortSignal.timeout(5000) });
    } catch {
      throw new HttpError(502, 'The Control Tower could not be reached');
    }
    if (response.status === 404) {
      throw new HttpError(404, 'Purchase order not found');
    }
    try {
      return await orderService.readData<PurchaseOrder>(response, `GET purchase order ${id}`);
    } catch {
      throw new HttpError(502, 'The Control Tower could not be reached');
    }
  }
}

export const purchaseOrderService = new PurchaseOrderService();
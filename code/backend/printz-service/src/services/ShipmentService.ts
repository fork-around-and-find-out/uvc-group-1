import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { dhlService, type DhlShipment } from './DhlService.js';

// What PRINTZ sees of a shipment of blank items on its way from the warehouse
export interface IncomingShipment {
  dhlOrderId: number;
  printzOrderId: number;
  dhlStatus: DhlShipment['orderStatus'];
  // Already includes every delay DHL has reported
  expectedDeliveryDate: string | null;
  delayed: boolean;
  reportedDelayDays: number;
  delayReason: string | null;
}

const toIncomingShipment = (shipment: DhlShipment): IncomingShipment => ({
  dhlOrderId: shipment.id,
  printzOrderId: shipment.printzOrderId as number,
  dhlStatus: shipment.orderStatus,
  expectedDeliveryDate: shipment.expectedDeliveryDate,
  delayed: shipment.reportedDelayDays > 0,
  reportedDelayDays: shipment.reportedDelayDays,
  delayReason: shipment.delayReason,
});

export class ShipmentService {
  // Every incoming shipment with its production order (null if PRINTZ doesn't know that order)
  async getAllIncomingShipments() {
    const shipments = await dhlService.getBlankItemShipments();
    if (!shipments) throw new HttpError(503, 'The DHL service is unavailable, so incoming shipments cannot be shown');

    const ids = [...new Set(shipments.map((shipment) => shipment.printzOrderId as number))];
    const orders = await prisma.printzOrder.findMany({ where: { id: { in: ids } }, include: { status: true } });
    const ordersById = new Map(orders.map((order) => [order.id, order]));

    return shipments.map((shipment) => ({
      ...toIncomingShipment(shipment),
      productionOrder: ordersById.get(shipment.printzOrderId as number) ?? null,
    }));
  }

  // The shipments for one production order; null when DHL can't be reached, so the order itself can still be shown
  async getIncomingShipmentsForOrder(printzOrderId: number): Promise<IncomingShipment[] | null> {
    const shipments = await dhlService.getBlankItemShipments(printzOrderId);
    return shipments?.map(toIncomingShipment) ?? null;
  }
}

export const shipmentService = new ShipmentService();

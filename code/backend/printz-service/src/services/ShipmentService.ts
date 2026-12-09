import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { BLANK_ITEMS_ROUTE, dhlService, type DhlShipment } from './DhlService.js';

// Times shown to people are in CET (NFR7), e.g. "9 December 2026 at 14:03:12 CET"
const formatCet = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(date);

const DHL_UNAVAILABLE = 'The DHL service is unavailable';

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
  // Set once PRINTZ has confirmed the blank items arrived (US-040): the moment itself, and the same moment in CET
  received: boolean;
  receivedAt: string | null;
  receivedAtCet: string | null;
}

const toIncomingShipment = (shipment: DhlShipment): IncomingShipment => ({
  dhlOrderId: shipment.id,
  printzOrderId: shipment.printzOrderId as number,
  dhlStatus: shipment.orderStatus,
  expectedDeliveryDate: shipment.expectedDeliveryDate,
  delayed: shipment.reportedDelayDays > 0,
  reportedDelayDays: shipment.reportedDelayDays,
  delayReason: shipment.delayReason,
  received: shipment.deliveredAt !== null,
  receivedAt: shipment.deliveredAt,
  receivedAtCet: shipment.deliveredAt ? formatCet(new Date(shipment.deliveredAt)) : null,
});

export class ShipmentService {
  // Every incoming shipment with its production order (null if PRINTZ doesn't know that order)
  async getAllIncomingShipments() {
    const shipments = await dhlService.getBlankItemShipments();
    if (!shipments) throw new HttpError(503, `${DHL_UNAVAILABLE}, so incoming shipments cannot be shown`);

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

  // PRINTZ confirms the blank items arrived: DHL marks the shipment delivered and stores the moment.
  // Only shipments of blank items to PRINTZ can be confirmed, only once, and only while they are on their way.
  async confirmReception(dhlOrderId: number): Promise<IncomingShipment> {
    const found = await dhlService.getShipment(dhlOrderId);
    if (!found) throw new HttpError(503, `${DHL_UNAVAILABLE}, so the reception cannot be confirmed`);
    const shipment = found.data;
    if (found.status !== 200 || !shipment || shipment.route !== BLANK_ITEMS_ROUTE || shipment.printzOrderId === null) {
      throw new HttpError(404, 'Incoming shipment not found');
    }

    // DHL decides whether the shipment can still be delivered (409 if it was already delivered or was cancelled)
    const confirmed = await dhlService.confirmDelivery(dhlOrderId);
    if (!confirmed) throw new HttpError(503, `${DHL_UNAVAILABLE}, so the reception cannot be confirmed`);
    if (confirmed.status === 409) {
      throw new HttpError(409, `The reception cannot be confirmed: ${confirmed.errorMessage ?? 'DHL refused it'}`);
    }
    if (confirmed.status !== 200 || !confirmed.data) {
      throw new HttpError(502, `DHL answered the confirmation with status ${confirmed.status}`);
    }
    return toIncomingShipment(confirmed.data);
  }
}

export const shipmentService = new ShipmentService();

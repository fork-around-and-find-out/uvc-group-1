// The expected delivery date is not stored: it is calculated from the pickup date every time an order is read.
// expected delivery = pickup date + transit days of the route + the delay days of the status, if the order is delayed

// How many days DHL needs for each route leg
export const TRANSIT_DAYS: Record<string, number> = {
  'Hong Kong - warehouse': 30,
  'warehouse - PRINTZ': 1,
  'PRINTZ - customer': 2,
};

// A delay is a status: an order in this status arrives its delayDays later
export const DELAYED_STATUS_LABEL = 'delayed';
// The first time an order gets this status, DHL has picked it up
export const PICKED_UP_STATUS_LABEL = 'shipped';

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

// null when the order has not been picked up yet, or its route has no known transit time
export function expectedDeliveryDate(
  pickupDate: Date | null,
  route: string,
  status: { label: string; delayDays: number },
): Date | null {
  const transitDays = TRANSIT_DAYS[route];
  if (!pickupDate || transitDays === undefined) return null;
  const delayDays = status.label === DELAYED_STATUS_LABEL ? status.delayDays : 0;
  return addDays(pickupDate, transitDays + delayDays);
}

// Adds expectedDeliveryDate to an order read from the database
export const withExpectedDelivery = <T extends { pickupDate: Date | null; route: string; orderStatus: { label: string; delayDays: number } }>(
  order: T,
) => ({ ...order, expectedDeliveryDate: expectedDeliveryDate(order.pickupDate, order.route, order.orderStatus) });

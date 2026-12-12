// The expected delivery date is not stored: it is calculated from the pickup date every time an order is read.
// expected delivery = pickup date + transit days of the route + the delay days of the current status

// How many days DHL needs for each route leg. Hong Kong - warehouse is 2 weeks of transport (FR32, UVC-Requirements.md);
// the 1 day of turnaround in Hong Kong is before DHL picks the order up, so it isn't part of the transit
export const TRANSIT_DAYS: Record<string, number> = {
  'Hong Kong - warehouse': 14,
  'warehouse - PRINTZ': 1,
  'PRINTZ - customer': 2,
};

// The first time an order gets this status, DHL has picked it up and it is on its way.
// Not 'picked up': that is the status every new order starts at when it is booked (the lowest id in the seed),
// before DHL has collected it, so it can't tell when the parcel really left.
export const PICKED_UP_STATUS_LABEL = 'in transit';

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

// null when the order has not been picked up yet, or its route has no known transit time
export function expectedDeliveryDate(
  pickupDate: Date | null,
  route: string,
  status: { delayDays: number },
): Date | null {
  const transitDays = TRANSIT_DAYS[route];
  if (!pickupDate || transitDays === undefined) return null;
  // A delay is a status (staff shortage, road accident, stuck in customs): while an order has it, it arrives its delayDays later
  return addDays(pickupDate, transitDays + status.delayDays);
}

// Adds expectedDeliveryDate to an order read from the database
export const withExpectedDelivery = <T extends { pickupDate: Date | null; route: string; orderStatus: { delayDays: number } }>(
  order: T,
) => ({ ...order, expectedDeliveryDate: expectedDeliveryDate(order.pickupDate, order.route, order.orderStatus) });

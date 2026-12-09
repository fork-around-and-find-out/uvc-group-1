// A purchase order is late when its expected arrival date has passed and it has not been received
// at the warehouse yet (FR11). Dates are compared as calendar days in CET, the Control Tower's time zone,
// so an order expected today only becomes late tomorrow.
const TIME_ZONE = 'Europe/Amsterdam';

// 2026-12-09T23:30:00Z → '2026-12-10' (already the 10th in CET)
export const dayInCet = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

// Expected arrival dates are stored as midnight UTC of that day, so the UTC date is the day itself
const storedDay = (date: Date) => date.toISOString().slice(0, 10);

export const isLate = (expectedArrival: Date, received: boolean, now: Date = new Date()) =>
  !received && storedDay(expectedArrival) < dayInCet(now);

// Adds the `late` flag to an order read from the database
export const withLateFlag = <T extends { expectedArrival: Date; status: { received: boolean } }>(
  order: T,
  now: Date = new Date(),
) => ({ ...order, late: isLate(order.expectedArrival, order.status.received, now) });

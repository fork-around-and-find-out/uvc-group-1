// Shipping from Hong Kong takes 14 days, plus 1 day turnaround
const SHIPPING_DAYS = 14;
const TURNAROUND_DAYS = 1;

// A date in CET (Dutch time) with its offset, e.g. "2026-12-10T13:20:00+01:00"
// Without a date it uses the time now
export function cetTimestamp(date: Date = new Date()) {
  // e.g. "2026-12-10 13:20:00 GMT+01:00"
  const dutchTime = date.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });
  // e.g. "2026-12-10T13:20:00 GMT+01:00"
  const withT = dutchTime.replace(' ', 'T');
  // e.g. "2026-12-10T13:20:00+01:00"
  return withT.replace(' GMT', '');
}

// Expected arrival = order date + 14 days + 1 day turnaround + the delay Hong Kong reported, in CET
export function calculateExpectedArrival(orderDate: Date, delayDays: number) {
  const arrival = new Date(orderDate);
  arrival.setUTCDate(arrival.getUTCDate() + SHIPPING_DAYS + TURNAROUND_DAYS + delayDays);
  return cetTimestamp(arrival);
}

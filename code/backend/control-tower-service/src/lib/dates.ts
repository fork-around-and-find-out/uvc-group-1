// A date in CET (Dutch time) with its offset, e.g. "2026-12-10T13:20:00+01:00"
export function cetTimestamp(date: Date) {
  // e.g. "2026-12-10 13:20:00 GMT+01:00"
  const dutchTime = date.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });
  return dutchTime.replace(' ', 'T').replace(' GMT', '');
}

// The same time a number of days later, in CET; null when there is no date yet
export function daysLater(timestamp: string | null, days: number) {
  if (timestamp === null) return null;
  const date = new Date(timestamp);
  date.setUTCDate(date.getUTCDate() + days);
  return cetTimestamp(date);
}

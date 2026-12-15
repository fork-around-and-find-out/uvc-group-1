// A date in CET (Dutch time) with its offset, e.g. "2026-12-10T13:20:00+01:00"
export function cetTimestamp(date: Date) {
  // e.g. "2026-12-10 13:20:00 GMT+01:00"
  const dutchTime = date.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });
  return dutchTime.replace(' ', 'T').replace(' GMT', '');
}

// The same time a number of days later
export function addDays(date: Date, days: number) {
  const later = new Date(date);
  later.setUTCDate(later.getUTCDate() + days);
  return later;
}

// The same for a date saved in CET; null when there is no date yet
export function daysLater(timestamp: string | null, days: number) {
  return timestamp === null ? null : cetTimestamp(addDays(new Date(timestamp), days));
}

// For people to read, in CET, e.g. "21 December 2026"
export function formatDay(date: Date) {
  return date.toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' });
}

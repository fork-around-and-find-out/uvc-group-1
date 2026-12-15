import { stockService } from './StockService.js';

// NFR3: the warehouse dispatches an order within 5 working days
const DISPATCH_WORKING_DAYS = 5;
// FR32: restocking from Hong Kong takes 2 weeks' transport plus 1 day
const RESTOCK_DAYS = 15;
// Delay Hong Kong has reported on its shipments, added to the restocking time (US-007).
// Set by hand until the Hong Kong service reports delays per SKU.
const SUPPLIER_DELAY_DAYS = Math.max(0, Number(process.env.SUPPLIER_DELAY_DAYS) || 0);

// US-008: while a busy period runs, its extra working days are added to every estimate.
// Fixed here until staff can manage busy periods; from/to are MM-DD and may wrap around the new year.
const BUSY_PERIODS = [
  { label: 'Christmas rush', from: '12-15', to: '12-31', extraWorkingDays: 3 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

// Easter Sunday of a year (the anonymous Gregorian algorithm), as a UTC date
const easterSunday = (year: number) => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
};

// US-040: the Dutch public holidays of a year that can fall on a weekday, as YYYY-MM-DD: the ones the
// Algemene termijnenwet lists (Easter Sunday and Whit Sunday are always Sundays). The same list as the
// webshop's frontend (code/frontend/webshop/src/lib/delivery.ts).
const holidaysByYear = new Map<number, Set<string>>();
const publicHolidays = (year: number) => {
  let holidays = holidaysByYear.get(year);
  if (!holidays) {
    const easter = easterSunday(year);
    const fromEaster = (days: number) => addDays(easter, days).toISOString().slice(0, 10);
    // King's Day is 27 April, or the 26th when the 27th is a Sunday
    const kingsDay = new Date(Date.UTC(year, 3, 27)).getUTCDay() === 0 ? '04-26' : '04-27';
    holidays = new Set([
      `${year}-01-01`, // New Year's Day
      fromEaster(1), // Easter Monday
      `${year}-${kingsDay}`, // King's Day
      `${year}-05-05`, // Liberation Day
      fromEaster(39), // Ascension Day
      fromEaster(50), // Whit Monday
      `${year}-12-25`, // Christmas Day
      `${year}-12-26`, // Boxing Day
    ]);
    holidaysByYear.set(year, holidays);
  }
  return holidays;
};

// Working days are Monday to Friday, except public holidays
const isWorkingDay = (date: Date) => {
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !publicHolidays(date.getUTCFullYear()).has(date.toISOString().slice(0, 10));
};

const addWorkingDays = (date: Date, days: number) => {
  let result = date;
  for (let added = 0; added < days;) {
    result = addDays(result, 1);
    if (isWorkingDay(result)) added++;
  }
  return result;
};

const activeBusyPeriod = (date: Date) => {
  const today = date.toISOString().slice(5, 10);
  return BUSY_PERIODS.find(({ from, to }) => (from <= to ? today >= from && today <= to : today >= from || today <= to));
};

// Dates shown to people are written in English (NFR8) in CET (NFR7)
export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(date);

export interface DeliveryEstimate {
  estimatedDelivery: Date;
  // True when the warehouse has too few in stock (or its stock is unknown), so restocking comes first
  includesRestock: boolean;
  busyPeriod: string | null;
}

export class DeliveryService {
  // FR23: delivery time based on stock level, supplier delays and busy periods.
  // Unknown stock counts as too few, so the webshop never promises a date it can't keep (US-007).
  async estimate(sku: string, quantity: number, from = new Date()) {
    const stock = await stockService.getLevel(sku);
    return { stock, ...this.calculate(stock === null || stock.quantity < quantity, from) };
  }

  // The estimate before any products are known: dispatch time plus any busy period
  estimateWithoutRestock(from = new Date()) {
    return this.calculate(false, from);
  }

  private calculate(includesRestock: boolean, from: Date): DeliveryEstimate {
    const busyPeriod = activeBusyPeriod(from);
    const dispatchFrom = includesRestock ? addDays(from, RESTOCK_DAYS + SUPPLIER_DELAY_DAYS) : from;
    return {
      estimatedDelivery: addWorkingDays(dispatchFrom, DISPATCH_WORKING_DAYS + (busyPeriod?.extraWorkingDays ?? 0)),
      includesRestock,
      busyPeriod: busyPeriod?.label ?? null,
    };
  }
}

export const deliveryService = new DeliveryService();

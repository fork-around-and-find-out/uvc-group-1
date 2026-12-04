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
  { label: 'Christmas rush', from: '11-15', to: '12-31', extraWorkingDays: 3 },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

// Working days are Monday to Friday; public holidays are not defined yet
const addWorkingDays = (date: Date, days: number) => {
  let result = date;
  for (let added = 0; added < days;) {
    result = addDays(result, 1);
    const weekday = result.getUTCDay();
    if (weekday !== 0 && weekday !== 6) added++;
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

// US-031 (#164): a short sales summary per product, calculated from the orders (FR9).
// Every period is counted back from now: the last 4 weeks (28 days), the last 3 months and the last 12 months.

const DAY_MS = 24 * 60 * 60 * 1000;

// One product line of an order, with the time the order was placed
export interface SoldPart {
  sku: string;
  quantity: number;
  orderedAt: Date;
}

export interface ProductInfo {
  sku: string;
  title: string;
}

// The units sold in one period, and the average per week or per month (rounded to 1 decimal)
export interface PeriodSales {
  total: number;
  average: number;
}

// Selling more, less or the same per week in the last 4 weeks than on average over the last 12 months;
// 'too-few' when it sold too little to tell, 'none' when it didn't sell at all
export type Trend = 'up' | 'down' | 'flat' | 'too-few' | 'none';

export interface ProductSales extends ProductInfo {
  last4Weeks: PeriodSales;
  last3Months: PeriodSales;
  last12Months: PeriodSales;
  trend: Trend;
  // When it was last ordered, for the dead stock (US-032); null when it didn't sell in the last 12 months
  lastSoldAt: string | null;
}

const WEEKS_PER_YEAR = 52;
// With fewer units sold in the last 12 months, one order more or less would already turn the trend around
export const MIN_UNITS_FOR_TREND = 10;

export interface SalesTrends {
  // When the summary was calculated, and the first moment each period counts
  to: string;
  from: { last4Weeks: string; last3Months: string; last12Months: string };
  // Every product, most sold in the last 12 months first
  products: ProductSales[];
}

// The same moment the given number of months earlier, e.g. 15 March → 15 December.
// On a day the earlier month doesn't have (31 May → 31 February), it is the last day of that month.
export function monthsBefore(date: Date, months: number) {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - months);
  const daysInMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), daysInMonth));
  return result;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

// The weekly average of the last 4 weeks against the weekly average of the last 12 months, both rounded to 1 decimal
export function trendOf(last4WeeksTotal: number, last12MonthsTotal: number): Trend {
  if (last12MonthsTotal === 0) return 'none';
  if (last12MonthsTotal < MIN_UNITS_FOR_TREND) return 'too-few';
  const recent = round1(last4WeeksTotal / 4);
  const usual = round1(last12MonthsTotal / WEEKS_PER_YEAR);
  return recent > usual ? 'up' : recent < usual ? 'down' : 'flat';
}

export function calculateSalesTrends(products: ProductInfo[], parts: SoldPart[], now: Date = new Date()): SalesTrends {
  const periods = {
    last4Weeks: { from: new Date(now.getTime() - 28 * DAY_MS), units: 4 },
    last3Months: { from: monthsBefore(now, 3), units: 3 },
    last12Months: { from: monthsBefore(now, 12), units: 12 },
  };
  type PeriodName = keyof typeof periods;
  const names = Object.keys(periods) as PeriodName[];

  // Units sold per product per period; a product that didn't sell stays at 0
  const totals = new Map(products.map(({ sku }) => [sku, { last4Weeks: 0, last3Months: 0, last12Months: 0 }]));
  // The newest order of each product in the last 12 months
  const lastSold = new Map<string, Date>();
  for (const { sku, quantity, orderedAt } of parts) {
    const productTotals = totals.get(sku);
    if (!productTotals || orderedAt > now) continue;
    for (const name of names) {
      if (orderedAt >= periods[name].from) productTotals[name] += quantity;
    }
    const last = lastSold.get(sku);
    if (orderedAt >= periods.last12Months.from && (!last || orderedAt > last)) lastSold.set(sku, orderedAt);
  }

  const summary = (total: number, name: PeriodName): PeriodSales => ({ total, average: round1(total / periods[name].units) });

  return {
    to: now.toISOString(),
    from: {
      last4Weeks: periods.last4Weeks.from.toISOString(),
      last3Months: periods.last3Months.from.toISOString(),
      last12Months: periods.last12Months.from.toISOString(),
    },
    products: products
      .map(({ sku, title }) => {
        const t = totals.get(sku)!;
        return {
          sku,
          title,
          last4Weeks: summary(t.last4Weeks, 'last4Weeks'),
          last3Months: summary(t.last3Months, 'last3Months'),
          last12Months: summary(t.last12Months, 'last12Months'),
          trend: trendOf(t.last4Weeks, t.last12Months),
          lastSoldAt: lastSold.get(sku)?.toISOString() ?? null,
        };
      })
      .sort((a, b) =>
        b.last12Months.total - a.last12Months.total || b.last4Weeks.total - a.last4Weeks.total || a.sku.localeCompare(b.sku)),
  };
}

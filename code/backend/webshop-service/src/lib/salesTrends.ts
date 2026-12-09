// US-031 (#164): units sold per product per week and per month, calculated from the orders (FR9).
// Days, weeks and months are in UTC; a week starts on Monday.

const DAY_MS = 24 * 60 * 60 * 1000;

// last 4 weeks, last 3 months, last 12 months
export const SALES_PERIODS = ['4w', '3m', '12m'] as const;
export type SalesPeriod = (typeof SALES_PERIODS)[number];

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

export interface ProductSales extends ProductInfo {
  totalUnits: number;
  // Units sold in each week of `weeks` and each month of `months`, in the same order
  perWeek: number[];
  perMonth: number[];
}

export interface SalesTrends {
  period: SalesPeriod;
  // First day counted, and the time the statistics were calculated
  from: string;
  to: string;
  // The Monday each week starts on, e.g. "2026-11-16"
  weeks: string[];
  // e.g. "2026-11"
  months: string[];
  // Every product, best sellers first
  products: ProductSales[];
}

const startOfDay = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export const startOfWeek = (date: Date) => {
  const day = startOfDay(date);
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - daysSinceMonday * DAY_MS);
};

const startOfMonth = (date: Date, monthsBack = 0) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - monthsBack, 1));

const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const monthKey = (date: Date) => date.toISOString().slice(0, 7);

// 4w: this week and the 3 before it. 3m and 12m: this month and the 2 or 11 before it.
export function periodStart(period: SalesPeriod, now: Date) {
  switch (period) {
    case '4w':
      return new Date(startOfWeek(now).getTime() - 3 * 7 * DAY_MS);
    case '3m':
      return startOfMonth(now, 2);
    case '12m':
      return startOfMonth(now, 11);
  }
}

export function calculateSalesTrends(
  period: SalesPeriod,
  products: ProductInfo[],
  parts: SoldPart[],
  now: Date = new Date(),
): SalesTrends {
  const from = periodStart(period, now);

  const weeks: string[] = [];
  for (let week = startOfWeek(from); week <= now; week = new Date(week.getTime() + 7 * DAY_MS)) {
    weeks.push(dayKey(week));
  }
  const months: string[] = [];
  for (let month = startOfMonth(from); month <= now; month = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1))) {
    months.push(monthKey(month));
  }

  const rows = new Map<string, ProductSales>(
    products.map(({ sku, title }) => [
      sku,
      { sku, title, totalUnits: 0, perWeek: weeks.map(() => 0), perMonth: months.map(() => 0) },
    ]),
  );

  for (const { sku, quantity, orderedAt } of parts) {
    // Only orders inside the period count
    if (orderedAt < from || orderedAt > now) continue;
    const row = rows.get(sku);
    if (!row) continue;
    row.totalUnits += quantity;
    row.perWeek[weeks.indexOf(dayKey(startOfWeek(orderedAt)))] += quantity;
    row.perMonth[months.indexOf(monthKey(orderedAt))] += quantity;
  }

  return {
    period,
    from: dayKey(from),
    to: now.toISOString(),
    weeks,
    months,
    products: [...rows.values()].sort((a, b) => b.totalUnits - a.totalUnits || a.sku.localeCompare(b.sku)),
  };
}

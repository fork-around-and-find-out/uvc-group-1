// Unit tests for the sales summary (US-031): npm test
import { describe, expect, it } from '@jest/globals';
import { calculateSalesTrends, monthsBefore, trendOf, type SoldPart } from '../src/lib/salesTrends.js';

const now = new Date('2026-12-09T10:00:00Z');
const MUG = { sku: '02-L-W-00', title: 'Mug · Large · White' };
const SHIRT = { sku: '03-M-B-00', title: 'Shirt · Medium · Black' };
const BEAR = { sku: '01-S-P-00', title: 'Teddy bear · Small · Pink' };
const products = [MUG, SHIRT, BEAR];

const sold = (sku: string, quantity: number, orderedAt: string): SoldPart => ({ sku, quantity, orderedAt: new Date(orderedAt) });
const rowOf = (trends: ReturnType<typeof calculateSalesTrends>, sku: string) => trends.products.find((p) => p.sku === sku)!;

describe('periods, counted back from now', () => {
  const trends = calculateSalesTrends(products, [], now);

  it('last 4 weeks are the last 28 days', () => {
    expect(trends.from.last4Weeks).toBe('2026-11-11T10:00:00.000Z');
  });

  it('last 3 months and last 12 months start on the same date that many months ago', () => {
    expect(trends.from.last3Months).toBe('2026-09-09T10:00:00.000Z');
    expect(trends.from.last12Months).toBe('2025-12-09T10:00:00.000Z');
    expect(trends.to).toBe(now.toISOString());
  });

  it('goes back over the turn of the year, and to the last day of a shorter month', () => {
    expect(monthsBefore(new Date('2027-01-15T12:00:00Z'), 3).toISOString()).toBe('2026-10-15T12:00:00.000Z');
    expect(monthsBefore(new Date('2026-05-31T12:00:00Z'), 3).toISOString()).toBe('2026-02-28T12:00:00.000Z');
  });
});

describe('total and average per period', () => {
  const parts = [
    sold(MUG.sku, 1, '2026-12-09T09:59:59Z'), // in every period
    sold(MUG.sku, 10, '2026-11-11T10:00:00Z'), // first moment of the last 4 weeks
    sold(MUG.sku, 100, '2026-11-11T09:59:59Z'), // just before the last 4 weeks
    sold(MUG.sku, 1000, '2026-09-09T09:59:59Z'), // just before the last 3 months
    sold(MUG.sku, 7, '2025-12-09T10:00:00Z'), // first moment of the last 12 months
    sold(MUG.sku, 5000, '2025-12-09T09:59:59Z'), // just before the last 12 months
    sold(MUG.sku, 9000, '2026-12-09T10:00:01Z'), // after now
    sold(SHIRT.sku, 2, '2026-12-01T08:00:00Z'),
  ];
  const trends = calculateSalesTrends(products, parts, now);
  const mug = rowOf(trends, MUG.sku);

  it('counts only the orders inside each period', () => {
    expect(mug.last4Weeks.total).toBe(11);
    expect(mug.last3Months.total).toBe(111);
    expect(mug.last12Months.total).toBe(1118);
  });

  it('averages per week over 4 weeks and per month over 3 and 12 months, rounded to 1 decimal', () => {
    expect(mug.last4Weeks.average).toBe(2.8); // 11 / 4 = 2.75
    expect(mug.last3Months.average).toBe(37); // 111 / 3
    expect(mug.last12Months.average).toBe(93.2); // 1118 / 12 = 93.17
  });

  it('gives a product without sales 0 everywhere, and no trend', () => {
    const zero = { total: 0, average: 0 };
    expect(rowOf(trends, BEAR.sku)).toEqual({ ...BEAR, last4Weeks: zero, last3Months: zero, last12Months: zero, trend: 'none', lastSoldAt: null });
  });

  it('lists every product, most sold in the last 12 months first', () => {
    expect(trends.products.map((p) => p.sku)).toEqual([MUG.sku, SHIRT.sku, BEAR.sku]);
  });

  it('ignores order lines for products it does not know', () => {
    const withUnknown = calculateSalesTrends(products, [...parts, sold('99-X-X-00', 9, '2026-12-02T10:00:00Z')], now);
    expect(withUnknown.products.map((p) => p.sku)).toEqual([MUG.sku, SHIRT.sku, BEAR.sku]);
  });

  it('works without any products or orders', () => {
    expect(calculateSalesTrends([], [], now).products).toEqual([]);
  });
});

describe('trend: the last 4 weeks against the usual week of the last 12 months', () => {
  it('is up when the last 4 weeks sold more per week than usual', () => {
    // 20 / 4 = 5 a week against 52 / 52 = 1 a week
    expect(trendOf(20, 52)).toBe('up');
  });

  it('is down when the last 4 weeks sold less per week than usual', () => {
    // 4 / 4 = 1 a week against 520 / 52 = 10 a week
    expect(trendOf(4, 520)).toBe('down');
  });

  it('is flat when both are the same', () => {
    expect(trendOf(8, 104)).toBe('flat');
  });

  it('is none when the product did not sell', () => {
    expect(trendOf(0, 0)).toBe('none');
  });

  it('is too-few below 10 units in the last 12 months, however they are spread', () => {
    expect(trendOf(1, 1)).toBe('too-few');
    expect(trendOf(0, 9)).toBe('too-few');
    expect(trendOf(10, 10)).toBe('up');
    expect(trendOf(0, 10)).toBe('down');
  });

  it('is given for every product', () => {
    const trends = calculateSalesTrends(products, [sold(SHIRT.sku, 20, '2026-12-01T08:00:00Z')], now);
    expect(rowOf(trends, SHIRT.sku).trend).toBe('up');
  });
});

describe('date of last sale, for the dead stock (US-032)', () => {
  it('is the newest order of the product in the last 12 months', () => {
    const parts = [
      sold(MUG.sku, 1, '2026-10-01T08:00:00Z'),
      sold(MUG.sku, 1, '2026-11-20T08:00:00Z'),
      sold(MUG.sku, 1, '2026-03-05T08:00:00Z'),
    ];
    expect(rowOf(calculateSalesTrends(products, parts, now), MUG.sku).lastSoldAt).toBe('2026-11-20T08:00:00.000Z');
  });

  it('is null when the product did not sell in the last 12 months', () => {
    const parts = [
      sold(SHIRT.sku, 3, '2025-12-09T09:59:59Z'), // just before the last 12 months
      sold(SHIRT.sku, 3, '2026-12-09T10:00:01Z'), // after now
    ];
    const trends = calculateSalesTrends(products, parts, now);
    expect(rowOf(trends, SHIRT.sku).lastSoldAt).toBeNull();
    expect(rowOf(trends, BEAR.sku).lastSoldAt).toBeNull();
  });
});

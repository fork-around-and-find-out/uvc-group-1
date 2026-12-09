// Unit tests for the sales trends (US-031): npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSalesTrends, periodStart, startOfWeek, type SoldPart } from './salesTrends.js';
import { salesTrendsQuerySchema } from '../validation/schemas.js';

// A Wednesday; its week starts on Monday 2026-12-07
const now = new Date('2026-12-09T10:00:00Z');
const MUG = { sku: '02-L-W-00', title: 'Mug · Large · White' };
const SHIRT = { sku: '03-M-B-00', title: 'Shirt · Medium · Black' };
const BEAR = { sku: '01-S-P-00', title: 'Teddy bear · Small · Pink' };
const products = [MUG, SHIRT, BEAR];

const sold = (sku: string, quantity: number, orderedAt: string): SoldPart => ({ sku, quantity, orderedAt: new Date(orderedAt) });
const rowOf = (trends: ReturnType<typeof calculateSalesTrends>, sku: string) => trends.products.find((p) => p.sku === sku)!;

describe('periods', () => {
  it('starts a week on Monday', () => {
    assert.equal(startOfWeek(new Date('2026-12-13T23:59:59Z')).toISOString(), '2026-12-07T00:00:00.000Z');
    assert.equal(startOfWeek(new Date('2026-12-07T00:00:00Z')).toISOString(), '2026-12-07T00:00:00.000Z');
  });

  it('last 4 weeks: this week and the 3 before it', () => {
    const trends = calculateSalesTrends('4w', products, [], now);
    assert.equal(trends.from, '2026-11-16');
    assert.deepEqual(trends.weeks, ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    assert.deepEqual(trends.months, ['2026-11', '2026-12']);
  });

  it('last 3 months: this month and the 2 before it', () => {
    const trends = calculateSalesTrends('3m', products, [], now);
    assert.equal(trends.from, '2026-10-01');
    assert.deepEqual(trends.months, ['2026-10', '2026-11', '2026-12']);
    // 1 October is a Thursday, so the first week starts on Monday 28 September
    assert.equal(trends.weeks[0], '2026-09-28');
    assert.equal(trends.weeks.at(-1), '2026-12-07');
  });

  it('last 12 months: this month and the 11 before it', () => {
    const trends = calculateSalesTrends('12m', products, [], now);
    assert.equal(trends.from, '2026-01-01');
    assert.equal(trends.months.length, 12);
    assert.equal(trends.months[0], '2026-01');
    assert.equal(trends.months.at(-1), '2026-12');
  });

  it('goes back over the turn of the year', () => {
    assert.equal(periodStart('3m', new Date('2027-01-15T12:00:00Z')).toISOString(), '2026-11-01T00:00:00.000Z');
    assert.deepEqual(calculateSalesTrends('3m', products, [], new Date('2027-01-15T12:00:00Z')).months, ['2026-11', '2026-12', '2027-01']);
  });
});

describe('units sold per product per week and per month', () => {
  const parts = [
    sold(MUG.sku, 2, '2026-11-16T00:00:00Z'), // Monday: first moment of the period
    sold(MUG.sku, 3, '2026-11-22T23:59:59Z'), // Sunday: same week
    sold(MUG.sku, 1, '2026-12-01T08:00:00Z'), // week of 30 November, but December
    sold(SHIRT.sku, 4, '2026-12-09T09:00:00Z'), // today
    sold(SHIRT.sku, 1, '2026-12-08T12:00:00Z'),
  ];
  const trends = calculateSalesTrends('4w', products, parts, now);

  it('adds up the units per week', () => {
    assert.deepEqual(rowOf(trends, MUG.sku).perWeek, [5, 0, 1, 0]);
    assert.deepEqual(rowOf(trends, SHIRT.sku).perWeek, [0, 0, 0, 5]);
  });

  it('adds up the units per month', () => {
    assert.deepEqual(rowOf(trends, MUG.sku).perMonth, [5, 1]);
    assert.deepEqual(rowOf(trends, SHIRT.sku).perMonth, [0, 5]);
  });

  it('gives the total per product, best sellers first, and lists products that did not sell', () => {
    assert.deepEqual(
      trends.products.map((p) => [p.sku, p.totalUnits]),
      [[MUG.sku, 6], [SHIRT.sku, 5], [BEAR.sku, 0]],
    );
    assert.deepEqual(rowOf(trends, BEAR.sku).perWeek, [0, 0, 0, 0]);
    assert.equal(rowOf(trends, MUG.sku).title, MUG.title);
  });

  it('ignores order lines for products it does not know', () => {
    const withUnknown = calculateSalesTrends('4w', products, [...parts, sold('99-X-X-00', 9, '2026-12-02T10:00:00Z')], now);
    assert.deepEqual(withUnknown.products.map((p) => p.sku), [MUG.sku, SHIRT.sku, BEAR.sku]);
  });
});

describe('each period only counts orders in that period', () => {
  const parts = [
    sold(MUG.sku, 1, '2026-12-09T09:59:59Z'), // in every period
    sold(MUG.sku, 10, '2026-11-15T23:59:59Z'), // just before the last 4 weeks
    sold(MUG.sku, 100, '2026-09-30T23:59:59Z'), // just before the last 3 months
    sold(MUG.sku, 1000, '2025-12-31T23:59:59Z'), // just before the last 12 months
    sold(MUG.sku, 5000, '2026-12-09T10:00:01Z'), // after now
  ];
  const total = (period: '4w' | '3m' | '12m') => rowOf(calculateSalesTrends(period, products, parts, now), MUG.sku);

  it('last 4 weeks', () => assert.equal(total('4w').totalUnits, 1));
  it('last 3 months', () => assert.equal(total('3m').totalUnits, 11));
  it('last 12 months', () => assert.equal(total('12m').totalUnits, 111));

  it('the week and month totals add up to the period total', () => {
    for (const period of ['4w', '3m', '12m'] as const) {
      const row = total(period);
      const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
      assert.equal(sum(row.perWeek), row.totalUnits);
      assert.equal(sum(row.perMonth), row.totalUnits);
    }
  });
});

describe('period query', () => {
  it('shows the last 4 weeks when no period is given', () => {
    assert.deepEqual(salesTrendsQuerySchema.parse({}), { period: '4w' });
  });

  it('accepts the three periods and rejects anything else', () => {
    for (const period of ['4w', '3m', '12m']) assert.equal(salesTrendsQuerySchema.parse({ period }).period, period);
    const result = salesTrendsQuerySchema.safeParse({ period: '1y' });
    assert.equal(result.success, false);
    assert.match(result.error!.issues[0].message, /Period must be one of: 4w, 3m, 12m/);
  });
});

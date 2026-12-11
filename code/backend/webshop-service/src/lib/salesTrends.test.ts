// Unit tests for the sales summary (US-031): npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSalesTrends, monthsBefore, type SoldPart } from './salesTrends.js';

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
    assert.equal(trends.from.last4Weeks, '2026-11-11T10:00:00.000Z');
  });

  it('last 3 months and last 12 months start on the same date that many months ago', () => {
    assert.equal(trends.from.last3Months, '2026-09-09T10:00:00.000Z');
    assert.equal(trends.from.last12Months, '2025-12-09T10:00:00.000Z');
    assert.equal(trends.to, now.toISOString());
  });

  it('goes back over the turn of the year, and to the last day of a shorter month', () => {
    assert.equal(monthsBefore(new Date('2027-01-15T12:00:00Z'), 3).toISOString(), '2026-10-15T12:00:00.000Z');
    assert.equal(monthsBefore(new Date('2026-05-31T12:00:00Z'), 3).toISOString(), '2026-02-28T12:00:00.000Z');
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
    assert.equal(mug.last4Weeks.total, 11);
    assert.equal(mug.last3Months.total, 111);
    assert.equal(mug.last12Months.total, 1118);
  });

  it('averages per week over 4 weeks and per month over 3 and 12 months, rounded to 1 decimal', () => {
    assert.equal(mug.last4Weeks.average, 2.8); // 11 / 4 = 2.75
    assert.equal(mug.last3Months.average, 37); // 111 / 3
    assert.equal(mug.last12Months.average, 93.2); // 1118 / 12 = 93.17
  });

  it('gives a product without sales 0 everywhere', () => {
    const zero = { total: 0, average: 0 };
    assert.deepEqual(rowOf(trends, BEAR.sku), { ...BEAR, last4Weeks: zero, last3Months: zero, last12Months: zero });
  });

  it('lists every product, best sellers of the last 4 weeks first', () => {
    assert.deepEqual(trends.products.map((p) => p.sku), [MUG.sku, SHIRT.sku, BEAR.sku]);
  });

  it('ignores order lines for products it does not know', () => {
    const withUnknown = calculateSalesTrends(products, [...parts, sold('99-X-X-00', 9, '2026-12-02T10:00:00Z')], now);
    assert.deepEqual(withUnknown.products.map((p) => p.sku), [MUG.sku, SHIRT.sku, BEAR.sku]);
  });

  it('works without any products or orders', () => {
    assert.deepEqual(calculateSalesTrends([], [], now).products, []);
  });
});

import { test } from 'node:test';
import assert from 'node:assert';
import { calculateExpectedArrival } from '../src/lib/dates.js';

const orderDate = new Date('2026-12-10T12:00:00Z');

test('expected arrival is the order date + 14 days + 1 day turnaround, in CET', () => {
  assert.strictEqual(calculateExpectedArrival(orderDate, 0), '2026-12-25T13:00:00+01:00');
});

test('a reported delay is added on top', () => {
  assert.strictEqual(calculateExpectedArrival(orderDate, 3), '2026-12-28T13:00:00+01:00');
});

test('in summer CET is shown with +02:00', () => {
  assert.strictEqual(calculateExpectedArrival(new Date('2027-03-20T12:00:00Z'), 0), '2027-04-04T14:00:00+02:00');
});

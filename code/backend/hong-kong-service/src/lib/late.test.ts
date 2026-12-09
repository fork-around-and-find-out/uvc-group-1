// Unit tests for the "late" flag on purchase orders (US-017): npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dayInCet, isLate, withLateFlag } from './late.js';

// Expected arrival dates are stored as midnight UTC of the day
const day = (isoDay: string) => new Date(`${isoDay}T00:00:00Z`);
const now = new Date('2026-12-09T10:00:00Z');

describe('isLate', () => {
  it('flags an order whose expected arrival date has passed and that is not received', () => {
    assert.equal(isLate(day('2026-12-08'), false, now), true);
  });

  it('does not flag an order that was received, even if its expected arrival date has passed', () => {
    assert.equal(isLate(day('2026-12-08'), true, now), false);
  });

  it('does not flag an order that is expected today: the date has not passed yet', () => {
    assert.equal(isLate(day('2026-12-09'), false, now), false);
  });

  it('does not flag an order that is expected later', () => {
    assert.equal(isLate(day('2026-12-14'), false, now), false);
  });

  it('uses the day in CET: just after midnight in the Netherlands, yesterday has passed', () => {
    // 23:30 UTC on the 9th is 00:30 CET on the 10th
    const justAfterMidnightCet = new Date('2026-12-09T23:30:00Z');
    assert.equal(dayInCet(justAfterMidnightCet), '2026-12-10');
    assert.equal(isLate(day('2026-12-09'), false, justAfterMidnightCet), true);
  });
});

describe('withLateFlag', () => {
  it('adds the late flag and keeps every other field of the order', () => {
    const order = {
      id: 2,
      gfuOrderId: 100002,
      sku: 'HK-ITEM-002',
      quantity: 150,
      expectedArrival: day('2026-12-06'),
      statusId: 1,
      status: { id: 1, label: 'Ordered', received: false },
    };

    assert.deepEqual(withLateFlag(order, now), { ...order, late: true });
  });

  it('reads "received" from the status of the order', () => {
    const received = {
      expectedArrival: day('2026-12-03'),
      status: { label: 'Received at warehouse', received: true },
    };

    assert.equal(withLateFlag(received, now).late, false);
  });
});

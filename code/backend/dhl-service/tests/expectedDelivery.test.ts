// Unit tests for the expected delivery date, calculated from the pickup date on every read: npm test
import { describe, expect, it } from '@jest/globals';
import { PICKED_UP_STATUS_LABEL, TRANSIT_DAYS, expectedDeliveryDate, withExpectedDelivery } from '../src/lib/expectedDelivery.js';

const pickup = new Date('2026-12-01T09:30:00Z');

describe('the transit days of each route', () => {
  it('are two weeks from Hong Kong, a day to PRINTZ and two days to the customer', () => {
    expect(TRANSIT_DAYS).toEqual({
      'Hong Kong - warehouse': 14,
      'warehouse - PRINTZ': 1,
      'PRINTZ - customer': 2,
    });
  });

  it('start when the order is in transit, not when its pickup is planned', () => {
    expect(PICKED_UP_STATUS_LABEL).toBe('in transit');
  });
});

describe('the expected delivery date', () => {
  it.each([
    ['Hong Kong - warehouse', '2026-12-15T09:30:00Z'],
    ['warehouse - PRINTZ', '2026-12-02T09:30:00Z'],
    ['PRINTZ - customer', '2026-12-03T09:30:00Z'],
  ])('is the pickup date plus the transit days of %p', (route, expected) => {
    expect(expectedDeliveryDate(pickup, route, 0)).toEqual(new Date(expected));
  });

  it('is later by every delay since the pickup', () => {
    expect(expectedDeliveryDate(pickup, 'PRINTZ - customer', 3)).toEqual(new Date('2026-12-06T09:30:00Z'));
  });

  it('can go into the next month and year', () => {
    expect(expectedDeliveryDate(new Date('2026-12-25T09:30:00Z'), 'Hong Kong - warehouse', 0)).toEqual(new Date('2027-01-08T09:30:00Z'));
    expect(expectedDeliveryDate(new Date('2028-02-28T09:30:00Z'), 'warehouse - PRINTZ', 0)).toEqual(new Date('2028-02-29T09:30:00Z'));
  });

  it('keeps the time of the pickup, in whole days of 24 hours', () => {
    // Across the change to summer time on 29 March 2026, still the same UTC time
    expect(expectedDeliveryDate(new Date('2026-03-28T23:59:59.999Z'), 'PRINTZ - customer', 0))
      .toEqual(new Date('2026-03-30T23:59:59.999Z'));
  });

  it('leaves the pickup date alone', () => {
    const date = new Date(pickup);

    expectedDeliveryDate(date, 'Hong Kong - warehouse', 5);

    expect(date).toEqual(pickup);
  });

  it('is null while the order has not been picked up', () => {
    expect(expectedDeliveryDate(null, 'PRINTZ - customer', 0)).toBeNull();
    expect(expectedDeliveryDate(null, 'PRINTZ - customer', 4)).toBeNull();
  });

  it.each(['Amsterdam - Paris', '', 'printz - customer', 'PRINTZ - customer ', 'PRINTZ-customer'])(
    'is null for the unknown route %p',
    (route) => {
      expect(expectedDeliveryDate(pickup, route, 0)).toBeNull();
    },
  );
});

describe('an order with its expected delivery date', () => {
  const order = {
    id: 7,
    gfuOrderId: 3,
    route: 'warehouse - PRINTZ',
    pickupDate: pickup,
    delayDays: 2,
    fragile: true,
    orderStatus: { id: 4, label: 'in transit' },
  };

  it('has every field of the order, plus the date', () => {
    expect(withExpectedDelivery(order)).toEqual({ ...order, expectedDeliveryDate: new Date('2026-12-04T09:30:00Z') });
  });

  it('has a date of null when it has not been picked up', () => {
    expect(withExpectedDelivery({ ...order, pickupDate: null }).expectedDeliveryDate).toBeNull();
  });

  it('is a new object, so the order read from the database stays as it was', () => {
    const result = withExpectedDelivery(order);

    expect(result).not.toBe(order);
    expect(order).not.toHaveProperty('expectedDeliveryDate');
  });
});

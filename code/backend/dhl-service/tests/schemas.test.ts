// Unit tests for what the routes accept from clients and other services: npm test
import { describe, expect, it } from '@jest/globals';
import type { ZodTypeAny } from 'zod';
import {
  MAX_LIMIT,
  changeOrderStatusInputSchema,
  createOrderInputSchema,
  createStatusInputSchema,
  idSchema,
  orderFilterQuerySchema,
  paginationQuerySchema,
  updateOrderInputSchema,
  updateStatusInputSchema,
} from '../src/validation/schemas.js';

// The first message, as the error handler sends it; undefined when the input is accepted
const messageOf = (schema: ZodTypeAny, input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? undefined : result.error.issues[0].message;
};
const accepts = (schema: ZodTypeAny, input: unknown) => schema.safeParse(input).success;
// The input with one field left out
const without = (input: Record<string, unknown>, field: string) =>
  Object.fromEntries(Object.entries(input).filter(([name]) => name !== field));

describe('a path id', () => {
  const schema = idSchema('Order id');

  it.each([
    ['1', 1],
    ['42', 42],
    [7, 7],
    [' 7 ', 7],
    ['1e2', 100],
  ])('accepts %p as %p', (input, id) => {
    expect(schema.parse(input)).toBe(id);
  });

  it.each(['0', '-1', '1.5', 'abc', '', 'Infinity', '12abc', 0, -3, 2.5])('refuses %p with its name in the message', (input) => {
    expect(messageOf(schema, input)).toBe('Order id must be a positive whole number');
  });
});

describe('the pagination of a list', () => {
  it('starts at 0 without a limit when nothing is asked', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ offset: 0 });
  });

  it('turns the query strings into numbers', () => {
    expect(paginationQuerySchema.parse({ limit: '10', offset: '20' })).toEqual({ limit: 10, offset: 20 });
  });

  it('has a limit of 1 up to the most', () => {
    expect(MAX_LIMIT).toBe(100);
    expect(paginationQuerySchema.parse({ limit: '1' }).limit).toBe(1);
    expect(paginationQuerySchema.parse({ limit: '100' }).limit).toBe(100);
    expect(messageOf(paginationQuerySchema, { limit: '101' })).toBe('Limit can be at most 100');
    expect(accepts(paginationQuerySchema, { limit: '0' })).toBe(false);
  });

  it('may not start before the first item', () => {
    expect(messageOf(paginationQuerySchema, { offset: '-1' })).toBe('Offset cannot be negative');
  });

  it.each([{ limit: 'ten' }, { limit: '2.5' }, { offset: 'abc' }, { offset: '0.5' }])('refuses %p', (query) => {
    expect(accepts(paginationQuerySchema, query)).toBe(false);
  });

  it('ignores the filters in the same query string', () => {
    expect(paginationQuerySchema.parse({ route: 'warehouse - PRINTZ', gfuOrderId: '3' })).toEqual({ offset: 0 });
  });
});

describe('the filters of the list of orders', () => {
  it('may be left out', () => {
    expect(orderFilterQuerySchema.parse({})).toEqual({});
  });

  it('take a route and a GFU order id from the query string', () => {
    expect(orderFilterQuerySchema.parse({ route: ' warehouse - PRINTZ ', gfuOrderId: '3' }))
      .toEqual({ route: 'warehouse - PRINTZ', gfuOrderId: 3 });
  });

  it.each(['', '   '])('refuse the empty route %p', (route) => {
    expect(messageOf(orderFilterQuerySchema, { route })).toBe('Route cannot be empty');
  });

  it.each(['0', '-1', 'abc', '2.5'])('refuse the GFU order id %p', (gfuOrderId) => {
    expect(messageOf(orderFilterQuerySchema, { gfuOrderId })).toBe('GFU order id must be a positive whole number');
  });

  it('ignore the pagination in the same query string', () => {
    expect(orderFilterQuerySchema.parse({ limit: '5', offset: '1' })).toEqual({});
  });
});

describe('a new order', () => {
  const order = {
    gfuOrderId: 3,
    route: 'warehouse - PRINTZ',
    weightGrams: 250,
    heightMillimeters: 400,
    widthMillimeters: 600,
    depthMillimeters: 400,
  };

  it('needs a GFU order id, a route, a weight and its measurements', () => {
    expect(createOrderInputSchema.parse(order)).toEqual(order);
  });

  it.each(['gfuOrderId', 'route', 'weightGrams', 'heightMillimeters', 'widthMillimeters', 'depthMillimeters'])('needs a %s', (field) => {
    expect(accepts(createOrderInputSchema, without(order, field))).toBe(false);
  });

  it('has no status: every order starts at the initial one', () => {
    expect(createOrderInputSchema.parse({ ...order, statusId: 8 })).not.toHaveProperty('statusId');
  });

  it.each([
    [{ gfuOrderId: 0 }, 'Setting the GFU order ID is mandatory'],
    [{ route: '' }, 'Setting the route is mandatory'],
    [{ weightGrams: 0 }, 'Setting the weight is mandatory'],
    [{ heightMillimeters: 0 }, 'Setting the height is mandatory'],
    [{ widthMillimeters: -1 }, 'Setting the width is mandatory'],
    [{ depthMillimeters: 0 }, 'Setting the depth is mandatory'],
    [{ weightGrams: 250.5 }, 'Weight must be a whole number of grams'],
    [{ heightMillimeters: 0.5 }, 'Height must be a whole number of millimeters'],
    [{ widthMillimeters: 10.1 }, 'Width must be a whole number of millimeters'],
    [{ depthMillimeters: 99.9 }, 'Depth must be a whole number of millimeters'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createOrderInputSchema, { ...order, ...change })).toBe(message);
  });

  it.each([
    { gfuOrderId: '3' },
    { gfuOrderId: 3.5 },
    { route: 1 },
    { route: null },
    { weightGrams: '250' },
    { heightMillimeters: null },
    { widthMillimeters: [600] },
    { depthMillimeters: true },
  ])('refuses the wrong type: %p', (change) => {
    expect(accepts(createOrderInputSchema, { ...order, ...change })).toBe(false);
  });

  it('accepts a very heavy and large order', () => {
    expect(accepts(createOrderInputSchema, { ...order, weightGrams: 5_000_000, heightMillimeters: 100_000 })).toBe(true);
  });

  describe('its pickup date', () => {
    it('may be left out', () => {
      expect(createOrderInputSchema.parse(order)).not.toHaveProperty('pickupDate');
    });

    it.each([
      ['2026-12-20', '2026-12-20T00:00:00.000Z'],
      ['2026-12-20T10:00:00Z', '2026-12-20T10:00:00.000Z'],
      ['2026-12-20T11:00:00+01:00', '2026-12-20T10:00:00.000Z'],
    ])('is the date %p', (pickupDate, expected) => {
      expect(createOrderInputSchema.parse({ ...order, pickupDate }).pickupDate).toEqual(new Date(expected));
    });

    it('may be a number of milliseconds', () => {
      expect(createOrderInputSchema.parse({ ...order, pickupDate: Date.UTC(2026, 11, 20) }).pickupDate)
        .toEqual(new Date('2026-12-20T00:00:00Z'));
    });

    it('is refused when it is not a date', () => {
      expect(accepts(createOrderInputSchema, { ...order, pickupDate: 'next week' })).toBe(false);
      expect(accepts(createOrderInputSchema, { ...order, pickupDate: '' })).toBe(false);
      expect(accepts(createOrderInputSchema, { ...order, pickupDate: '2026-13-45' })).toBe(false);
    });
  });

  describe('fragile', () => {
    it('may be left out, true or false', () => {
      expect(createOrderInputSchema.parse(order)).not.toHaveProperty('fragile');
      expect(createOrderInputSchema.parse({ ...order, fragile: true }).fragile).toBe(true);
      expect(createOrderInputSchema.parse({ ...order, fragile: false }).fragile).toBe(false);
    });

    it.each(['true', 'yes', 1, 0, null])('cannot be %p', (fragile) => {
      expect(messageOf(createOrderInputSchema, { ...order, fragile })).toBe('Fragile must be true or false');
    });
  });

  describe('its delivery address', () => {
    it('may be left out', () => {
      expect(createOrderInputSchema.parse(order)).not.toHaveProperty('deliveryAddress');
    });

    it('has the spaces around it removed', () => {
      expect(createOrderInputSchema.parse({ ...order, deliveryAddress: '  Edisonweg 4, Vlissingen ' }).deliveryAddress)
        .toBe('Edisonweg 4, Vlissingen');
    });

    it('keeps line breaks and special characters inside it', () => {
      const deliveryAddress = 'Café "De Hoek"\nStraße 1 — 4381 Vlissingen';
      expect(createOrderInputSchema.parse({ ...order, deliveryAddress }).deliveryAddress).toBe(deliveryAddress);
    });

    it.each(['', '   '])('cannot be empty: %p', (deliveryAddress) => {
      expect(messageOf(createOrderInputSchema, { ...order, deliveryAddress })).toBe('Delivery address cannot be empty');
    });

    it.each([5, null, ['Edisonweg 4'], { street: 'Edisonweg' }])('must be text, not %p', (deliveryAddress) => {
      expect(messageOf(createOrderInputSchema, { ...order, deliveryAddress })).toBe('Delivery address must be text');
    });
  });
});

describe('a change of status', () => {
  it('needs a status id', () => {
    expect(changeOrderStatusInputSchema.parse({ statusId: 4 })).toEqual({ statusId: 4 });
  });

  it.each([
    [{}, 'Selecting a status is mandatory'],
    [{ statusId: 0 }, 'Selecting a status is mandatory'],
    [{ statusId: -1 }, 'Selecting a status is mandatory'],
  ])('refuses %p', (input, message) => {
    expect(messageOf(changeOrderStatusInputSchema, input)).toBe(message);
  });

  it.each([{ statusId: '4' }, { statusId: 1.5 }, { statusId: null }, { statusId: true }])('refuses the wrong type: %p', (input) => {
    expect(accepts(changeOrderStatusInputSchema, input)).toBe(false);
  });

  it('only takes the status id', () => {
    expect(changeOrderStatusInputSchema.parse({ statusId: 4, delayDays: 3 })).toEqual({ statusId: 4 });
  });
});

describe('a change to an order', () => {
  it('may change nothing or one field', () => {
    expect(updateOrderInputSchema.parse({})).toEqual({});
    expect(updateOrderInputSchema.parse({ fragile: true })).toEqual({ fragile: true });
  });

  it.each([{ route: '' }, { statusId: 0 }, { weightGrams: 0 }, { heightMillimeters: 1.5 }, { fragile: 'no' }, { depthMillimeters: '3' }])(
    'refuses %p',
    (input) => {
      expect(accepts(updateOrderInputSchema, input)).toBe(false);
    },
  );
});

describe('a status', () => {
  const status = { label: 'stuck in customs', description: 'Order will be delivered when cleared from customs', delayDays: 1 };

  it('needs a label, a description and its delay', () => {
    expect(createStatusInputSchema.parse(status)).toEqual(status);
  });

  it('may have no delay', () => {
    expect(accepts(createStatusInputSchema, { ...status, delayDays: 0 })).toBe(true);
  });

  it.each([
    [{ label: '' }, 'Setting the label is mandatory'],
    [{ description: '' }, 'Setting the description is mandatory'],
    [{ delayDays: -1 }, 'Setting the delay is mandatory'],
    [{ delayDays: 1.5 }, 'Delay must be a whole number of days'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createStatusInputSchema, { ...status, ...change })).toBe(message);
  });

  it.each(['label', 'description', 'delayDays'])('needs a %s', (field) => {
    expect(accepts(createStatusInputSchema, without(status, field))).toBe(false);
  });

  it('may change nothing or one field', () => {
    expect(updateStatusInputSchema.parse({})).toEqual({});
    expect(updateStatusInputSchema.parse({ delayDays: 3 })).toEqual({ delayDays: 3 });
    expect(accepts(updateStatusInputSchema, { label: '' })).toBe(false);
    expect(accepts(updateStatusInputSchema, { delayDays: -2 })).toBe(false);
  });
});

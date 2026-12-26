// Unit tests for what the routes accept from clients and other services: npm test
import { describe, expect, it } from '@jest/globals';
import type { ZodTypeAny } from 'zod';
import {
  MAX_LIMIT,
  createControlTowerStaffInputSchema,
  createOrderInputSchema,
  createOrganizationInputSchema,
  createPurchaseOrderInputSchema,
  createStatusChangeInputSchema,
  createStockTaskInputSchema,
  createTaskInputSchema,
  idSchema,
  paginationQuerySchema,
  purchaseOrderExceptionInputSchema,
  purchaseOrderStatusInputSchema,
  stockThresholdInputSchema,
  updateControlTowerStaffInputSchema,
  updateOrderInputSchema,
  updateOrganizationInputSchema,
  updateStatusChangeInputSchema,
  updateTaskInputSchema,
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
  const message = 'Order id must be a positive whole number';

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
    expect(messageOf(schema, input)).toBe(message);
  });

  it('names the id it is for', () => {
    expect(messageOf(idSchema('Purchase order id'), 'x')).toBe('Purchase order id must be a positive whole number');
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
    expect(accepts(paginationQuerySchema, { limit: '-5' })).toBe(false);
  });

  it('may not start before the first item', () => {
    expect(messageOf(paginationQuerySchema, { offset: '-1' })).toBe('Offset cannot be negative');
  });

  it.each([{ limit: 'ten' }, { limit: '2.5' }, { offset: 'abc' }, { offset: '0.5' }])('refuses %p', (query) => {
    expect(accepts(paginationQuerySchema, query)).toBe(false);
  });

  it('can start far past the last item', () => {
    expect(paginationQuerySchema.parse({ offset: '100000' })).toEqual({ offset: 100000 });
  });
});

describe('a new staff member', () => {
  const staff = { username: 'jdoe', password: 'password123', role: 'operator' };

  it('has a username, a password and a role', () => {
    expect(createControlTowerStaffInputSchema.parse(staff)).toEqual(staff);
  });

  it('has the spaces around its fields removed', () => {
    expect(createControlTowerStaffInputSchema.parse({ username: '  jdoe ', password: ' password123 ', role: ' operator' }))
      .toEqual(staff);
  });

  it.each([
    [{ username: '' }, 'Username is mandatory'],
    [{ username: '   ' }, 'Username is mandatory'],
    [{ role: '' }, 'Role is mandatory'],
    [{ password: '1234567' }, 'Password must be at least 8 characters long'],
    [{ password: '  1234567  ' }, 'Password must be at least 8 characters long'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createControlTowerStaffInputSchema, { ...staff, ...change })).toBe(message);
  });

  it('accepts a password of exactly 8 characters', () => {
    expect(accepts(createControlTowerStaffInputSchema, { ...staff, password: '12345678' })).toBe(true);
  });

  it.each(['username', 'password', 'role'])('needs a %s', (field) => {
    expect(accepts(createControlTowerStaffInputSchema, without(staff, field))).toBe(false);
  });

  it.each([{ username: 5 }, { password: 12345678 }, { role: null }, { role: ['admin'] }])('refuses fields that are not text: %p', (change) => {
    expect(accepts(createControlTowerStaffInputSchema, { ...staff, ...change })).toBe(false);
  });
});

describe('a change to a staff member', () => {
  it('may change nothing', () => {
    expect(updateControlTowerStaffInputSchema.parse({})).toEqual({});
  });

  it('may change one field', () => {
    expect(updateControlTowerStaffInputSchema.parse({ role: ' admin ' })).toEqual({ role: 'admin' });
  });

  it.each([{ username: ' ' }, { password: 'short' }, { role: '' }, { username: 1 }])('refuses %p', (input) => {
    expect(accepts(updateControlTowerStaffInputSchema, input)).toBe(false);
  });
});

describe('a new order', () => {
  const order = { customer: 1001, status: 'CREATED', estimatedDeliveryTime: '2027-01-15T10:30:00Z' };

  it('needs a customer, a status and an expected delivery', () => {
    expect(createOrderInputSchema.parse(order)).toEqual(order);
  });

  it('may have the webshop\'s id and an owner', () => {
    expect(createOrderInputSchema.parse({ ...order, id: 7, currentOwner: 2 })).toEqual({ ...order, id: 7, currentOwner: 2 });
  });

  it.each(['2027-01-15', '2027-01-15T10:30:00+01:00', 'January 15, 2027'])('accepts the date %p', (estimatedDeliveryTime) => {
    expect(accepts(createOrderInputSchema, { ...order, estimatedDeliveryTime })).toBe(true);
  });

  it.each([
    [{ id: 0 }, 'Order id must be a positive whole number'],
    [{ id: -1 }, 'Order id must be a positive whole number'],
    [{ customer: 0 }, 'Customer ID is mandatory'],
    [{ currentOwner: 0 }, 'Current owner must be a positive whole number'],
    [{ status: ' ' }, 'Status is mandatory'],
    [{ estimatedDeliveryTime: 'not a date' }, 'Invalid date format for estimated delivery time'],
    [{ estimatedDeliveryTime: '' }, 'Invalid date format for estimated delivery time'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createOrderInputSchema, { ...order, ...change })).toBe(message);
  });

  it.each([
    { id: 1.5 },
    { id: '7' },
    { customer: '1001' },
    { customer: 10.5 },
    { estimatedDeliveryTime: 1768473000000 },
    { estimatedDeliveryTime: null },
  ])('refuses the wrong type: %p', (change) => {
    expect(accepts(createOrderInputSchema, { ...order, ...change })).toBe(false);
  });

  it.each(['customer', 'status', 'estimatedDeliveryTime'])('needs a %s', (field) => {
    expect(accepts(createOrderInputSchema, without(order, field))).toBe(false);
  });
});

describe('a change to an order', () => {
  it('may change nothing', () => {
    expect(updateOrderInputSchema.parse({})).toEqual({});
  });

  it('leaves out its status, which only a status change changes', () => {
    expect(updateOrderInputSchema.parse({ status: 'DELIVERED', customer: 2 })).toEqual({ customer: 2 });
  });

  it.each([{ customer: 0 }, { currentOwner: -1 }, { estimatedDeliveryTime: 'tomorrow' }, { customer: '2' }])('refuses %p', (input) => {
    expect(accepts(updateOrderInputSchema, input)).toBe(false);
  });
});

describe('a new task', () => {
  const task = { orderId: 1, description: 'Pack items into box', action: 'PACK' };

  it('needs an order, a description and an action', () => {
    expect(createTaskInputSchema.parse(task)).toEqual(task);
  });

  it.each([
    [{ orderId: 0 }, 'Selecting an Order is mandatory'],
    [{ description: '  ' }, 'Description is mandatory'],
    [{ action: '' }, 'Action is mandatory'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createTaskInputSchema, { ...task, ...change })).toBe(message);
  });

  it.each([{ orderId: '1' }, { orderId: 1.1 }, { description: 3 }, { action: true }])('refuses the wrong type: %p', (change) => {
    expect(accepts(createTaskInputSchema, { ...task, ...change })).toBe(false);
  });

  it('may change nothing or one field', () => {
    expect(updateTaskInputSchema.parse({})).toEqual({});
    expect(updateTaskInputSchema.parse({ action: ' CALL ' })).toEqual({ action: 'CALL' });
    expect(accepts(updateTaskInputSchema, { orderId: 0 })).toBe(false);
    expect(accepts(updateTaskInputSchema, { description: '' })).toBe(false);
  });
});

describe('a new status change', () => {
  const change = { orderId: 1, author: 'Warehouse', lastStatus: 'CREATED', newStatus: 'Picking' };

  it('needs an order, an author and both statuses', () => {
    expect(createStatusChangeInputSchema.parse(change)).toEqual(change);
  });

  it('may have a delay, say that the customer has the order and have a note', () => {
    const input = { ...change, delayDays: 2, withCustomer: true, note: ' Broken mug ' };

    expect(createStatusChangeInputSchema.parse(input)).toEqual({ ...input, note: 'Broken mug' });
  });

  it.each([
    [{ author: undefined }, 'Author organization name is mandatory'],
    [{ author: '' }, 'Author organization name is mandatory'],
    [{ author: '  ' }, 'Author organization name is mandatory'],
    [{ author: 3 }, 'Author must be an organization name'],
    [{ author: null }, 'Author must be an organization name'],
    [{ orderId: 0 }, 'Selecting an Order is mandatory'],
    [{ lastStatus: '' }, 'Last status is mandatory'],
    [{ newStatus: ' ' }, 'New status is mandatory'],
    [{ delayDays: -1 }, 'Delay cannot be negative'],
    [{ delayDays: 366 }, 'Delay can be at most 365 days'],
    [{ note: 'x'.repeat(501) }, 'Note can be at most 500 characters'],
  ])('refuses %p', (input, message) => {
    expect(messageOf(createStatusChangeInputSchema, { ...change, ...input })).toBe(message);
  });

  it('accepts a delay of 0 up to a year', () => {
    expect(accepts(createStatusChangeInputSchema, { ...change, delayDays: 0 })).toBe(true);
    expect(accepts(createStatusChangeInputSchema, { ...change, delayDays: 365 })).toBe(true);
  });

  it('accepts a note of 500 characters, counted without the spaces around it', () => {
    expect(accepts(createStatusChangeInputSchema, { ...change, note: 'x'.repeat(500) })).toBe(true);
    expect(accepts(createStatusChangeInputSchema, { ...change, note: `  ${'x'.repeat(500)}  ` })).toBe(true);
  });

  it.each([{ delayDays: 1.5 }, { delayDays: '2' }, { withCustomer: 'true' }, { withCustomer: 1 }, { note: 5 }, { orderId: '1' }])(
    'refuses the wrong type: %p',
    (input) => {
      expect(accepts(createStatusChangeInputSchema, { ...change, ...input })).toBe(false);
    },
  );

  it('keeps the author as it was sent, case included', () => {
    expect(createStatusChangeInputSchema.parse({ ...change, author: ' dhl ' }).author).toBe('dhl');
  });
});

describe('a change to a status change', () => {
  it('may change nothing or one field', () => {
    expect(updateStatusChangeInputSchema.parse({})).toEqual({});
    expect(updateStatusChangeInputSchema.parse({ author: ' DHL ' })).toEqual({ author: 'DHL' });
  });

  it.each([
    [{ author: 3 }, 'Author must be an organization name'],
  ])('refuses %p', (input, message) => {
    expect(messageOf(updateStatusChangeInputSchema, input)).toBe(message);
  });

  it.each([{ author: '' }, { orderId: 0 }, { lastStatus: '' }, { newStatus: '' }])('refuses %p', (input) => {
    expect(accepts(updateStatusChangeInputSchema, input)).toBe(false);
  });

  it('does not take a delay', () => {
    expect(updateStatusChangeInputSchema.parse({ delayDays: 3 })).toEqual({});
  });
});

describe('an organization', () => {
  it('needs a name', () => {
    expect(createOrganizationInputSchema.parse({ name: ' DHL ' })).toEqual({ name: 'DHL' });
    expect(messageOf(createOrganizationInputSchema, { name: '' })).toBe('Organization name is mandatory');
    expect(accepts(createOrganizationInputSchema, {})).toBe(false);
    expect(accepts(createOrganizationInputSchema, { name: 1 })).toBe(false);
  });

  it('may keep its name', () => {
    expect(updateOrganizationInputSchema.parse({})).toEqual({});
    expect(accepts(updateOrganizationInputSchema, { name: '  ' })).toBe(false);
  });
});

describe('a new purchase order', () => {
  const purchaseOrder = { sku: '02-L-W-01', quantity: 100 };

  it('needs a SKU and a quantity', () => {
    expect(createPurchaseOrderInputSchema.parse({ sku: ' 02-L-W-01 ', quantity: 100 })).toEqual(purchaseOrder);
  });

  it('may have the order that waits for it and how many that order is short', () => {
    expect(createPurchaseOrderInputSchema.parse({ ...purchaseOrder, orderId: 4, shortfall: 60 }))
      .toEqual({ ...purchaseOrder, orderId: 4, shortfall: 60 });
  });

  it.each([
    [{ sku: '' }, 'SKU is mandatory'],
    [{ quantity: 0 }, 'Quantity must be at least 1'],
    [{ orderId: 0 }, 'Order id must be at least 1'],
    [{ shortfall: 0 }, 'Shortfall must be at least 1'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createPurchaseOrderInputSchema, { ...purchaseOrder, ...change })).toBe(message);
  });

  it.each([{ quantity: 1.5 }, { quantity: '100' }, { sku: 201 }, { orderId: null }])('refuses the wrong type: %p', (change) => {
    expect(accepts(createPurchaseOrderInputSchema, { ...purchaseOrder, ...change })).toBe(false);
  });
});

describe('a status of a purchase order', () => {
  const status = { author: 'Hong Kong', status: 'Confirmed', changedAt: '2026-12-10T12:20:00Z', delayDays: 0 };

  it.each([
    'Confirmed', 'Preparing', 'Ready for pickup',
    'Pickup planned', 'Picked up', 'Processing', 'In transit', 'Staff shortage', 'Road accident', 'Stuck in customs', 'Delivered',
    'Received',
  ])('can be %p', (value) => {
    expect(accepts(purchaseOrderStatusInputSchema, { ...status, status: value })).toBe(true);
  });

  it.each(['confirmed', 'RECEIVED', 'Shipped', '', ' Confirmed'])('cannot be %p', (value) => {
    expect(messageOf(purchaseOrderStatusInputSchema, { ...status, status: value })).toMatch(/^Status must be one of: Confirmed, /);
  });

  it('may have an expected arrival, also null, or none', () => {
    expect(purchaseOrderStatusInputSchema.parse(status)).toEqual(status);
    expect(purchaseOrderStatusInputSchema.parse({ ...status, expectedArrival: null }).expectedArrival).toBeNull();
    expect(purchaseOrderStatusInputSchema.parse({ ...status, expectedArrival: '2026-12-25T13:00:00+01:00' }).expectedArrival)
      .toBe('2026-12-25T13:00:00+01:00');
  });

  it.each([
    [{ author: '' }, 'Author organization name is mandatory'],
    [{ changedAt: 'yesterday' }, 'Invalid date format for changed at'],
    [{ delayDays: -1 }, 'Delay cannot be negative'],
    [{ delayDays: 366 }, 'Delay can be at most 365 days'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(purchaseOrderStatusInputSchema, { ...status, ...change })).toBe(message);
  });

  it('needs the days it is late, also when it is on time', () => {
    expect(accepts(purchaseOrderStatusInputSchema, without(status, 'delayDays'))).toBe(false);
  });

  it.each([{ status: 1 }, { changedAt: 0 }, { delayDays: '0' }, { expectedArrival: 5 }])('refuses the wrong type: %p', (change) => {
    expect(accepts(purchaseOrderStatusInputSchema, { ...status, ...change })).toBe(false);
  });
});

describe('an exception on a purchase order', () => {
  const exception = {
    type: 'Out of stock',
    description: 'No more red mugs',
    delayDays: 3,
    reportedAt: '2026-12-10T13:20:00+01:00',
    expectedArrival: '2026-12-28T13:00:00+01:00',
  };

  it.each(['Out of stock', 'Unable to fulfil', 'Incident'])('can be of type %p', (type) => {
    expect(accepts(purchaseOrderExceptionInputSchema, { ...exception, type })).toBe(true);
  });

  it.each(['out of stock', 'Other', ''])('cannot be of type %p', (type) => {
    expect(messageOf(purchaseOrderExceptionInputSchema, { ...exception, type })).toBe('Type must be Out of stock, Unable to fulfil or Incident');
  });

  it('needs an expected arrival, which may be null', () => {
    expect(accepts(purchaseOrderExceptionInputSchema, without(exception, 'expectedArrival'))).toBe(false);
    expect(accepts(purchaseOrderExceptionInputSchema, { ...exception, expectedArrival: null })).toBe(true);
  });

  it.each([
    [{ description: ' ' }, 'Description is mandatory'],
    [{ reportedAt: 'now' }, 'Invalid date format for reported at'],
    [{ delayDays: -2 }, 'Delay cannot be negative'],
    [{ delayDays: 400 }, 'Delay can be at most 365 days'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(purchaseOrderExceptionInputSchema, { ...exception, ...change })).toBe(message);
  });
});

describe('the re-order threshold of a product', () => {
  it.each([0, 1, 150, 1_000_000])('can be %p', (threshold) => {
    expect(stockThresholdInputSchema.parse({ threshold })).toEqual({ threshold });
  });

  it.each([
    [{}, 'Threshold is mandatory'],
    [{ threshold: '150' }, 'Threshold must be a whole number'],
    [{ threshold: null }, 'Threshold must be a whole number'],
    [{ threshold: 2.5 }, 'Threshold must be a whole number'],
    [{ threshold: -1 }, 'Threshold cannot be negative'],
  ])('refuses %p', (input, message) => {
    expect(messageOf(stockThresholdInputSchema, input)).toBe(message);
  });
});

describe('a stock task the warehouse reports', () => {
  const report = { sku: '02-L-W-00', quantity: 10, threshold: 20 };

  it('has the SKU, the stock and the threshold', () => {
    expect(createStockTaskInputSchema.parse({ ...report, sku: ' 02-L-W-00 ' })).toEqual(report);
  });

  it('may be about a product that is out of stock or has a threshold of 0', () => {
    expect(accepts(createStockTaskInputSchema, { ...report, quantity: 0, threshold: 0 })).toBe(true);
  });

  it.each([
    [{ sku: '' }, 'SKU is mandatory'],
    [{ quantity: -1 }, 'Quantity cannot be negative'],
    [{ threshold: -1 }, 'Threshold cannot be negative'],
  ])('refuses %p', (change, message) => {
    expect(messageOf(createStockTaskInputSchema, { ...report, ...change })).toBe(message);
  });

  it.each([{ quantity: 1.5 }, { quantity: '10' }, { threshold: undefined }, { sku: null }])('refuses the wrong type: %p', (change) => {
    expect(accepts(createStockTaskInputSchema, { ...report, ...change })).toBe(false);
  });
});

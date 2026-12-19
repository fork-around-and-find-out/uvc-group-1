#!/usr/bin/env node

/**
 * DHL-SERVICE API SMOKE TEST
 *
 * Run the server first: npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4004), or BASE_URL if set.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4004}`;

async function request(method, path, { body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Seeded order ids are not fixed (autoincrement keeps counting after a reseed), so the first listed order is used
let orderId;
const firstOrderId = async () => {
  orderId ??= (await request('GET', '/orders?limit=1')).data?.data?.[0]?.id;
  return orderId;
};

const newOrder = {
  gfuOrderId: 42,
  route: 'warehouse - PRINTZ',
  weightGrams: 1500,
  heightMillimeters: 200,
  widthMillimeters: 300,
  depthMillimeters: 100,
};

// US-039: blank items from the warehouse to PRINTZ, already picked up. Linked to PRINTZ by the GFU order id.
// The expected delivery date is calculated: pickup date + 1 day on this route, + 2 days after a staff shortage
const blankItemShipment = { ...newOrder, pickupDate: '2026-12-20' };
let shipmentId;

// Status ids by label, from GET /statuses
const statusId = async (label) =>
  (await request('GET', '/statuses')).data?.data?.find((status) => status.label === label)?.id;
const DAY_MS = 24 * 60 * 60 * 1000;
const changeStatus = async (id, label) => request('POST', `/orders/${id}/status`, { body: { statusId: await statusId(label) } });
// A new order on a route, and its id
const createOn = async (route) => (await request('POST', '/orders', { body: { ...newOrder, route } })).data?.data?.id;

const tests = [
  {
    name: 'Health check', expect: 200,
    fn: () => request('GET', '/health'),
    check: (res) => res.data?.service === 'dhl-service',
  },
  {
    name: 'Unknown route returns 404', expect: 404,
    fn: () => request('GET', '/does-not-exist'),
    check: (res) => res.data?.error?.code === 'NOT_FOUND' && typeof res.data?.meta?.messageID === 'string',
  },

  // Statuses
  {
    name: 'List statuses', expect: 200,
    fn: () => request('GET', '/statuses'),
    check: (res) => Array.isArray(res.data?.data) && res.data.data.length > 0,
  },

  // Orders
  {
    name: 'List orders with their status', expect: 200,
    fn: () => request('GET', '/orders'),
    check: (res) => Array.isArray(res.data?.data) && typeof res.data.data[0]?.orderStatus?.label === 'string',
  },
  {
    name: 'List orders paginated', expect: 200,
    fn: () => request('GET', '/orders?limit=2&offset=1'),
    check: (res) => res.data?.data?.length === 2 && res.data.meta.limit === 2 && res.data.meta.offset === 1,
  },
  { name: 'Limit above maximum is rejected', expect: 400, fn: () => request('GET', '/orders?limit=1000') },
  {
    name: 'Filter on a GFU order gives only its DHL orders', expect: 200,
    fn: async () => {
      const first = (await request('GET', '/orders?limit=1')).data?.data?.[0];
      return request('GET', `/orders?gfuOrderId=${first?.gfuOrderId}`);
    },
    check: (res) => Array.isArray(res.data?.data) && res.data.data.length > 0
      && res.data.data.every((order) => order.gfuOrderId === res.data.data[0].gfuOrderId),
  },
  { name: 'Invalid GFU order filter returns 400', expect: 400, fn: () => request('GET', '/orders?gfuOrderId=abc') },
  {
    name: 'Get order by id', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => res.data?.data?.id === orderId && res.data.data.orderStatus?.id === res.data.data.statusId,
  },
  { name: 'Unknown order returns 404', expect: 404, fn: () => request('GET', '/orders/99999') },
  { name: 'Invalid order id returns 400', expect: 400, fn: () => request('GET', '/orders/abc') },
  {
    name: 'Create order starts at pickup planned (#269)', expect: 201,
    fn: () => request('POST', '/orders', { body: newOrder }),
    check: (res) => res.data?.data?.gfuOrderId === 42 && res.data.data.statusId === 1 && res.data.data.orderStatus?.label === 'pickup planned'
      && res.data.data.fragile === false,
  },
  {
    name: 'Create fragile order', expect: 201,
    fn: () => request('POST', '/orders', { body: { ...newOrder, fragile: true } }),
    check: (res) => res.data?.data?.fragile === true,
  },
  {
    name: 'Create order with invalid fragile returns 400', expect: 400,
    fn: () => request('POST', '/orders', { body: { ...newOrder, fragile: 'yes' } }),
  },
  {
    name: 'Create order without route returns 400', expect: 400,
    fn: () => request('POST', '/orders', { body: { ...newOrder, route: undefined } }),
  },
  {
    name: 'Change order status', expect: 200,
    // A new order, so the test can run again: the status an order already has is refused
    fn: async () => request('POST', `/orders/${await createOn(newOrder.route)}/status`, { body: { statusId: 2 } }),
    check: (res) => res.data?.data?.statusId === 2 && res.data.data.orderStatus?.id === 2,
  },
  {
    name: 'Change to unknown status returns 404', expect: 404,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 99999 } }),
  },
  {
    name: 'Change status of unknown order returns 404', expect: 404,
    fn: () => request('POST', '/orders/99999/status', { body: { statusId: 1 } }),
  },
  {
    name: 'Change status without statusId returns 400', expect: 400,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: {} }),
  },

  // US-039: blank items on their way to PRINTZ
  {
    name: 'Create blank-item shipment with a pickup date: expected delivery is calculated', expect: 201,
    fn: () => request('POST', '/orders', { body: blankItemShipment }),
    check: (res) => res.data?.data?.pickupDate === '2026-12-20T00:00:00.000Z'
      && res.data.data.expectedDeliveryDate === '2026-12-21T00:00:00.000Z',
    after: (res) => { shipmentId = res.data?.data?.id; },
  },
  {
    name: 'Hong Kong - warehouse takes 14 days (the 2 weeks of FR32)', expect: 201,
    fn: () => request('POST', '/orders', { body: { ...blankItemShipment, route: 'Hong Kong - warehouse' } }),
    check: (res) => res.data?.data?.expectedDeliveryDate === '2027-01-03T00:00:00.000Z',
  },
  {
    name: 'Create order with an invalid pickup date returns 400', expect: 400,
    fn: () => request('POST', '/orders', { body: { ...blankItemShipment, pickupDate: 'not a date' } }),
  },
  {
    name: 'Filter orders by route and GFU order id', expect: 200,
    fn: () => request('GET', `/orders?route=${encodeURIComponent('warehouse - PRINTZ')}&gfuOrderId=${newOrder.gfuOrderId}`),
    check: (res) => res.data?.data?.some((order) => order.id === shipmentId)
      && res.data.data.every((order) => order.route === 'warehouse - PRINTZ' && order.gfuOrderId === newOrder.gfuOrderId),
  },
  { name: 'Invalid gfuOrderId filter returns 400', expect: 400, fn: () => request('GET', '/orders?gfuOrderId=abc') },
  {
    name: 'A delay is a status change: the order arrives the delay days of the status later', expect: 200,
    fn: () => changeStatus(shipmentId, 'staff shortage'),
    check: (res) => res.data?.data?.orderStatus?.label === 'staff shortage'
      && res.data.data.expectedDeliveryDate === '2026-12-23T00:00:00.000Z',
  },
  {
    name: 'Choosing the status it already has returns 409, so the delay is not added twice', expect: 409,
    fn: () => changeStatus(shipmentId, 'staff shortage'),
    check: (res) => res.data?.error?.message.includes("already 'staff shortage'"),
  },
  {
    name: 'Back to in transit: the lost days stay, and so does the pickup date', expect: 200,
    fn: () => changeStatus(shipmentId, 'in transit'),
    check: (res) => res.data?.data?.pickupDate === '2026-12-20T00:00:00.000Z'
      && res.data.data.delayDays === 2 && res.data.data.expectedDeliveryDate === '2026-12-23T00:00:00.000Z',
  },
  {
    name: 'A second delay is added to the first', expect: 200,
    fn: () => changeStatus(shipmentId, 'road accident'),
    check: (res) => res.data?.data?.delayDays === 3 && res.data.data.expectedDeliveryDate === '2026-12-24T00:00:00.000Z',
  },
  {
    name: 'A delay before the pickup is in the pickup date already', expect: 200,
    fn: async () => {
      const id = await createOn(newOrder.route);
      await changeStatus(id, 'staff shortage');
      return changeStatus(id, 'in transit');
    },
    check: (res) => res.data?.data?.delayDays === 0
      && Date.parse(res.data.data.expectedDeliveryDate) - Date.parse(res.data.data.pickupDate) === DAY_MS,
  },
  {
    name: 'An order from the warehouse to PRINTZ does not go through customs', expect: 409,
    fn: async () => changeStatus(await createOn('warehouse - PRINTZ'), 'stuck in customs'),
    check: (res) => res.data?.error?.message.includes('customs'),
  },
  {
    name: 'An order from PRINTZ to the customer does not go through customs', expect: 409,
    fn: async () => changeStatus(await createOn('PRINTZ - customer'), 'stuck in customs'),
  },
  {
    name: 'An order from Hong Kong can be stuck in customs', expect: 200,
    fn: async () => changeStatus(await createOn('Hong Kong - warehouse'), 'stuck in customs'),
    check: (res) => res.data?.data?.orderStatus?.label === 'stuck in customs',
  },
  {
    name: 'Not picked up yet: no expected delivery date', expect: 201,
    fn: () => request('POST', '/orders', { body: newOrder }),
    check: (res) => res.data?.data?.pickupDate === null && res.data.data.expectedDeliveryDate === null,
  },
  {
    name: 'First move to in transit sets the pickup date to now, and expected delivery to a day later', expect: 200,
    fn: async () => {
      return changeStatus(await createOn(newOrder.route), 'in transit');
    },
    check: (res) => {
      const pickup = Date.parse(res.data?.data?.pickupDate);
      return Math.abs(Date.now() - pickup) < 60_000
        && Date.parse(res.data.data.expectedDeliveryDate) - pickup === DAY_MS;
    },
  },
  {
    name: 'There is no separate delay route', expect: 404,
    fn: async () => request('POST', `/orders/${shipmentId}/delay`, { body: { delayDays: 1 } }),
  },
];

async function runTests() {
  console.log('\nDHL-SERVICE API SMOKE TEST\n');
  console.log(`Target: ${BASE}\n`);

  let failed = 0;
  for (const test of tests) {
    try {
      const result = await test.fn();
      const ok = result.status === test.expect && (test.check?.(result) ?? true);
      if (!ok) failed++;
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${test.name} (got ${result.status}, expected ${test.expect})`);
      if (!ok) console.log(`     ${JSON.stringify(result.data)}`);
      test.after?.(result);
    } catch (error) {
      console.log(`\nConnection error: ${error.cause?.code || error.message}`);
      console.log(`Make sure the server is running at ${BASE} (npm run dev)\n`);
      process.exit(1);
    }
  }

  console.log(`\n${tests.length - failed}/${tests.length} passed\n`);
  process.exit(failed ? 1 : 0);
}

runTests();

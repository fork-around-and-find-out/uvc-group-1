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

// US-039: blank items from the warehouse to PRINTZ, linked to a production order
const blankItemShipment = {
  ...newOrder,
  printzOrderId: 1,
  expectedDeliveryDate: '2026-12-20',
};
let shipmentId;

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
    name: 'Get order by id', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => res.data?.data?.id === orderId && res.data.data.orderStatus?.id === res.data.data.statusId,
  },
  { name: 'Unknown order returns 404', expect: 404, fn: () => request('GET', '/orders/99999') },
  { name: 'Invalid order id returns 400', expect: 400, fn: () => request('GET', '/orders/abc') },
  {
    name: 'Create order starts at the initial status', expect: 201,
    fn: () => request('POST', '/orders', { body: newOrder }),
    check: (res) => res.data?.data?.gfuOrderId === 42 && res.data.data.statusId === 1 && res.data.data.orderStatus?.id === 1,
  },
  {
    name: 'Create order without route returns 400', expect: 400,
    fn: () => request('POST', '/orders', { body: { ...newOrder, route: undefined } }),
  },
  {
    name: 'Change order status', expect: 200,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 2 } }),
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
    name: 'Create blank-item shipment linked to a production order', expect: 201,
    fn: () => request('POST', '/orders', { body: blankItemShipment }),
    check: (res) => res.data?.data?.printzOrderId === 1
      && res.data.data.expectedDeliveryDate === '2026-12-20T00:00:00.000Z'
      && res.data.data.reportedDelayDays === 0 && res.data.data.delayReason === null,
    after: (res) => { shipmentId = res.data?.data?.id; },
  },
  {
    name: 'Create order with an invalid expected delivery date returns 400', expect: 400,
    fn: () => request('POST', '/orders', { body: { ...blankItemShipment, expectedDeliveryDate: 'not a date' } }),
  },
  {
    name: 'Filter orders by route and production order', expect: 200,
    fn: () => request('GET', `/orders?route=${encodeURIComponent('warehouse - PRINTZ')}&printzOrderId=1`),
    check: (res) => res.data?.data?.some((order) => order.id === shipmentId)
      && res.data.data.every((order) => order.route === 'warehouse - PRINTZ' && order.printzOrderId === 1),
  },
  { name: 'Invalid printzOrderId filter returns 400', expect: 400, fn: () => request('GET', '/orders?printzOrderId=abc') },
  {
    name: 'Delay moves the expected delivery date back', expect: 200,
    fn: () => request('POST', `/orders/${shipmentId}/delay`, { body: { delayDays: 3, reason: 'Storm at the hub' } }),
    check: (res) => res.data?.data?.expectedDeliveryDate === '2026-12-23T00:00:00.000Z'
      && res.data.data.reportedDelayDays === 3 && res.data.data.delayReason === 'Storm at the hub',
  },
  {
    name: 'A second delay adds to the new date and the total delay', expect: 200,
    fn: () => request('POST', `/orders/${shipmentId}/delay`, { body: { delayDays: 2 } }),
    check: (res) => res.data?.data?.expectedDeliveryDate === '2026-12-25T00:00:00.000Z'
      && res.data.data.reportedDelayDays === 5 && res.data.data.delayReason === null,
  },
  {
    name: 'Delay of 0 days returns 400', expect: 400,
    fn: () => request('POST', `/orders/${shipmentId}/delay`, { body: { delayDays: 0 } }),
  },
  {
    name: 'Delay without delayDays returns 400', expect: 400,
    fn: () => request('POST', `/orders/${shipmentId}/delay`, { body: {} }),
  },
  { name: 'Delay of unknown order returns 404', expect: 404, fn: () => request('POST', '/orders/99999/delay', { body: { delayDays: 1 } }) },
  {
    name: 'Delay of an order without expected delivery date returns 409', expect: 409,
    fn: async () => {
      const created = await request('POST', '/orders', { body: newOrder });
      return request('POST', `/orders/${created.data?.data?.id}/delay`, { body: { delayDays: 1 } });
    },
  },

  // US-040: the receiver (PRINTZ) confirms delivery
  {
    name: 'New order has no confirmed delivery yet', expect: 200,
    fn: () => request('GET', `/orders/${shipmentId}`),
    check: (res) => res.data?.data?.deliveredAt === null,
  },
  {
    name: 'Confirm delivery sets the status to delivered and stores the time', expect: 200,
    fn: () => request('POST', `/orders/${shipmentId}/delivery`),
    check: (res) => res.data?.data?.orderStatus?.label === 'delivered'
      && Math.abs(Date.parse(res.data.data.deliveredAt) - Date.now()) < 60_000,
  },
  {
    name: 'Confirming the same delivery again returns 409', expect: 409,
    fn: () => request('POST', `/orders/${shipmentId}/delivery`),
    check: (res) => res.data?.error?.code === 'CONFLICT' && /already confirmed on .+ CES?T$/.test(res.data.error.message),
  },
  {
    name: 'Confirming delivery of a cancelled order returns 409', expect: 409,
    fn: async () => {
      const created = await request('POST', '/orders', { body: blankItemShipment });
      await request('POST', `/orders/${created.data?.data?.id}/status`, { body: { statusId: 5 } });
      return request('POST', `/orders/${created.data?.data?.id}/delivery`);
    },
  },
  { name: 'Confirming delivery of an unknown order returns 404', expect: 404, fn: () => request('POST', '/orders/99999/delivery') },
  { name: 'Confirming delivery with an invalid id returns 400', expect: 400, fn: () => request('POST', '/orders/abc/delivery') },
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

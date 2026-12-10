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

// An exception as Hong Kong sends it
const purchaseOrderException = {
  gfuOrderId: 1,
  type: 'Incident',
  description: 'Fire in the factory',
  delayDays: 5,
  reportedAt: '2026-12-10T13:20:00+01:00',
  expectedArrival: '2026-12-30T13:00:00+01:00',
};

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
    name: 'Create order starts at the initial status', expect: 201,
    fn: () => request('POST', '/orders', { body: newOrder }),
    check: (res) => res.data?.data?.gfuOrderId === 42 && res.data.data.statusId === 1 && res.data.data.orderStatus?.id === 1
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

  // Purchase order updates from Hong Kong
  {
    name: 'Record a purchase order update', expect: 201,
    fn: () => request('POST', '/purchase-order-updates', { body: { gfuOrderId: 1, status: 'Preparing', changedAt: '2026-12-10T13:20:00+01:00', expectedArrival: '2026-12-25T13:00:00+01:00' } }),
    check: (res) => res.data?.data?.status === 'Preparing' && res.data.data.expectedArrival === '2026-12-25T13:00:00+01:00',
  },
  {
    name: 'Unknown purchase order status returns 400', expect: 400,
    fn: () => request('POST', '/purchase-order-updates', { body: { gfuOrderId: 1, status: 'Shipped', changedAt: '2026-12-10T13:20:00+01:00', expectedArrival: '2026-12-25T13:00:00+01:00' } }),
  },
  {
    name: 'List purchase order updates', expect: 200,
    fn: () => request('GET', '/purchase-order-updates'),
    check: (res) => Array.isArray(res.data?.data) && res.data.data.length > 0,
  },

  // Purchase order exceptions from Hong Kong
  {
    name: 'Record a purchase order exception', expect: 201,
    fn: () => request('POST', '/purchase-order-exceptions', { body: purchaseOrderException }),
    check: (res) => res.data?.data?.type === 'Incident' && res.data.data.delayDays === 5,
  },
  {
    name: 'Unknown exception type returns 400', expect: 400,
    fn: () => request('POST', '/purchase-order-exceptions', { body: { ...purchaseOrderException, type: 'Flood' } }),
  },
  {
    name: 'List purchase order exceptions', expect: 200,
    fn: () => request('GET', '/purchase-order-exceptions'),
    check: (res) => Array.isArray(res.data?.data) && res.data.data.length > 0,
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

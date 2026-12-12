#!/usr/bin/env node

/**
 * PRINTZ-SERVICE API SMOKE TEST
 *
 * Run the server first: npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4005), or BASE_URL if set.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4005}`;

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

const tests = [
  { name: 'Health check', expect: 200, fn: () => request('GET', '/health') },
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
  {
    name: 'There are exactly the four production statuses', expect: 200,
    fn: () => request('GET', '/statuses'),
    check: (res) => JSON.stringify(res.data?.data?.map((status) => status.label))
      === JSON.stringify(['Received', 'In Production', 'Delayed', 'Ready for Pickup']),
  },

  // Orders
  {
    name: 'List orders with their status', expect: 200,
    fn: () => request('GET', '/orders'),
    check: (res) => Array.isArray(res.data?.data) && typeof res.data.data[0]?.status?.label === 'string',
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
    check: (res) => res.data?.data?.id === orderId && res.data.data.status?.id === res.data.data.statusId,
  },
  { name: 'Unknown order returns 404', expect: 404, fn: () => request('GET', '/orders/99999') },
  { name: 'Invalid order id returns 400', expect: 400, fn: () => request('GET', '/orders/abc') },
  {
    name: 'Create order starts at the initial status', expect: 201,
    fn: () => request('POST', '/orders', { body: { gfuOrderId: 42, sku: '02-L-W-00' } }),
    check: (res) => res.data?.data?.gfuOrderId === 42 && res.data.data.statusId === 1,
  },
  { name: 'Create order without gfuOrderId returns 400', expect: 400, fn: () => request('POST', '/orders', { body: { sku: '02-L-W-00' } }) },
  { name: 'Create order without SKU returns 400', expect: 400, fn: () => request('POST', '/orders', { body: { gfuOrderId: 42 } }) },
  {
    name: 'Production order shows its GFU order, SKU and a link to the customer order', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => {
      const order = res.data?.data;
      return typeof order?.gfuOrderId === 'number'
        && typeof order.sku === 'string' && order.sku.length > 0
        && order.customerOrderUrl === `/webshop/orders/${order.gfuOrderId}`;
    },
  },
  {
    name: 'Filter on a GFU order gives only its production orders', expect: 200,
    fn: () => request('GET', '/orders?gfuOrderId=42'),
    check: (res) => Array.isArray(res.data?.data) && res.data.data.length > 0
      && res.data.data.every((order) => order.gfuOrderId === 42),
  },
  { name: 'Invalid GFU order filter returns 400', expect: 400, fn: () => request('GET', '/orders?gfuOrderId=abc') },
  {
    name: 'Change order status', expect: 200,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 2 } }),
    check: (res) => res.data?.data?.statusId === 2 && res.data.data.status?.id === 2,
  },
  {
    name: 'Changing to the status the order already has returns 409', expect: 409,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 2 } }),
  },
  {
    name: 'The status change is stored with a CET timestamp', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}/status-changes`),
    check: (res) => {
      const last = res.data?.data?.at(-1);
      return last?.newStatus === 'In Production' && /T\d{2}:\d{2}:\d{2}\+0[12]:00$/.test(last.changedAt);
    },
  },
  { name: 'History of unknown order returns 404', expect: 404, fn: () => request('GET', '/orders/99999/status-changes') },
  {
    name: 'Change to unknown status returns 404', expect: 404,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 99999 } }),
  },
  {
    name: 'Change status of unknown order returns 404', expect: 404,
    fn: () => request('POST', '/orders/99999/status', { body: { statusId: 1 } }),
  },
  { name: 'Change status without statusId returns 400', expect: 400, fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: {} }) },
];

async function runTests() {
  console.log('\nPRINTZ-SERVICE API SMOKE TEST\n');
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

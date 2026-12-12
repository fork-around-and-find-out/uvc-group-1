#!/usr/bin/env node

/**
 * API GATEWAY SMOKE TEST
 *
 * Run the gateway first: npm run dev
 * Make sure every backend service is running too (docker compose up starts them all).
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 3000), or BASE_URL if set.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

// Unique per run so register doesn't collide with earlier runs
const email = `gateway-${Date.now()}@example.com`;
const password = 'supersecret1';
let token;
let staffToken;

async function request(method, path, { body, token } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Each service is reached under its prefix; the gateway strips it before forwarding
const services = [
  { name: 'control-tower-service', prefix: '/control-tower' },
  { name: 'hong-kong-service', prefix: '/hong-kong' },
  { name: 'warehouse-service', prefix: '/warehouse' },
  { name: 'dhl-service', prefix: '/dhl' },
  { name: 'printz-service', prefix: '/printz' },
  { name: 'webshop-service', prefix: '/webshop' },
];

const dhlOrder = {
  gfuOrderId: 42,
  route: 'warehouse - PRINTZ',
  weightGrams: 1500,
  heightMillimeters: 200,
  widthMillimeters: 300,
  depthMillimeters: 100,
};

// US-039: a PRINTZ production order and the DHL shipment of its blank items share the GFU order id
let productionOrder;
const blankItemsFor = (gfuOrderId) =>
  request('GET', `/dhl/orders?route=${encodeURIComponent('warehouse - PRINTZ')}&gfuOrderId=${gfuOrderId}`);
const delayStatusId = async () =>
  (await request('GET', '/dhl/statuses')).data?.data?.find((status) => status.label === 'staff shortage')?.id;
const changeStatus = (token) => request('POST', '/webshop/orders/999999/status', { token, body: { statusId: 3 } });

const tests = [
  { name: 'Health check', expect: 200, fn: () => request('GET', '/health') },
  ...services.map(({ name, prefix }) => ({
    name: `GET ${prefix}/health -> ${name}`, expect: 200,
    fn: () => request('GET', `${prefix}/health`),
    check: (res) => res.data?.service === name,
  })),
  {
    name: 'Query string is forwarded and the meta URI keeps the prefix', expect: 200,
    fn: () => request('GET', '/dhl/orders?limit=1'),
    check: (res) => res.data?.data?.length === 1 && res.data.meta?.originalRequestURI === `${BASE}/dhl/orders?limit=1`,
  },
  {
    name: 'POST /dhl/orders (body is forwarded)', expect: 201,
    fn: () => request('POST', '/dhl/orders', { body: dhlOrder }),
    check: (res) => res.data?.data?.gfuOrderId === dhlOrder.gfuOrderId,
  },
  { name: 'Path that only starts with a prefix is not forwarded', expect: 404, fn: () => request('GET', '/dhlx') },
  {
    name: 'US-039: a production order shows its blank-item shipment with DHL status and expected delivery date', expect: 200,
    fn: async () => {
      productionOrder = (await request('GET', '/printz/orders?limit=1')).data?.data?.[0];
      await request('POST', '/dhl/orders', { body: { ...dhlOrder, gfuOrderId: productionOrder?.gfuOrderId, pickupDate: '2026-12-20' } });
      return blankItemsFor(productionOrder?.gfuOrderId);
    },
    check: (res) => res.data?.data?.some((shipment) => shipment.gfuOrderId === productionOrder.gfuOrderId
      && typeof shipment.orderStatus?.label === 'string'
      && shipment.expectedDeliveryDate === '2026-12-21T00:00:00.000Z'),
  },
  {
    name: 'US-039: a delay from DHL moves the expected delivery date of the production order', expect: 200,
    fn: async () => {
      const shipment = (await blankItemsFor(productionOrder?.gfuOrderId)).data?.data
        ?.find((order) => order.pickupDate === '2026-12-20T00:00:00.000Z');
      await request('POST', `/dhl/orders/${shipment?.id}/status`, { body: { statusId: await delayStatusId() } });
      return blankItemsFor(productionOrder?.gfuOrderId);
    },
    check: (res) => res.data?.data?.some((shipment) => shipment.orderStatus?.label === 'staff shortage'
      && shipment.expectedDeliveryDate === '2026-12-23T00:00:00.000Z'),
  },
  {
    name: 'A DHL status change is sent to the Control Tower with DHL as the author', expect: 200,
    fn: async () => {
      // The DHL order uses the id of a Control Tower order as its GFU order id
      const controlTowerOrder = (await request('GET', '/control-tower/orders?limit=1')).data?.data?.[0];
      const shipment = (await request('POST', '/dhl/orders', { body: { ...dhlOrder, gfuOrderId: controlTowerOrder?.id } })).data?.data;
      await request('POST', `/dhl/orders/${shipment?.id}/status`, { body: { statusId: await delayStatusId() } });
      const dhl = (await request('GET', '/control-tower/organizations')).data?.data?.find((org) => org.name === 'DHL');
      const res = await request('GET', '/control-tower/status-changes');
      return { ...res, expected: { orderId: controlTowerOrder?.id, author: dhl?.id, lastStatus: shipment?.orderStatus?.label } };
    },
    check: (res) => res.data?.data?.some((change) => change.orderId === res.expected.orderId
      && change.author === res.expected.author
      && change.lastStatus === res.expected.lastStatus
      && change.newStatus === 'staff shortage'),
  },
  {
    name: 'US-040: confirming reception moves the DHL shipment to delivered, and the Control Tower records it from DHL', expect: 200,
    fn: async () => {
      const controlTowerOrder = (await request('GET', '/control-tower/orders?limit=1')).data?.data?.[0];
      const shipment = (await request('POST', '/dhl/orders', { body: { ...dhlOrder, gfuOrderId: controlTowerOrder?.id } })).data?.data;
      const delivered = (await request('GET', '/dhl/statuses')).data?.data?.find((status) => status.label === 'delivered');
      const confirmed = await request('POST', `/dhl/orders/${shipment?.id}/status`, { body: { statusId: delivered?.id } });
      const dhl = (await request('GET', '/control-tower/organizations')).data?.data?.find((org) => org.name === 'DHL');
      const res = await request('GET', '/control-tower/status-changes');
      return { ...res, confirmed, expected: { orderId: controlTowerOrder?.id, author: dhl?.id } };
    },
    check: (res) => res.confirmed.data?.data?.orderStatus?.label === 'delivered'
      && res.data?.data?.some((change) => change.orderId === res.expected.orderId
        && change.author === res.expected.author
        && change.newStatus === 'delivered'),
  },
  {
    name: 'A PRINTZ status change is sent to the Control Tower with PRINTZ as the author', expect: 200,
    fn: async () => {
      const controlTowerOrder = (await request('GET', '/control-tower/orders?limit=1')).data?.data?.[0];
      const printzOrder = (await request('POST', '/printz/orders', { body: { gfuOrderId: controlTowerOrder?.id, sku: '02-L-W-00' } })).data?.data;
      const inProduction =(await request('GET', '/printz/statuses')).data?.data?.find((status) => status.label === 'In Production');
      await request('POST', `/printz/orders/${printzOrder?.id}/status`, { body: { statusId: inProduction?.id } });
      const printz = (await request('GET', '/control-tower/organizations')).data?.data?.find((org) => org.name === 'PRINTZ');
      const res = await request('GET', '/control-tower/status-changes');
      return { ...res, expected: { orderId: controlTowerOrder?.id, author: printz?.id, lastStatus: printzOrder?.status?.label } };
    },
    check: (res) => res.data?.data?.some((change) => change.orderId === res.expected.orderId
      && change.author === res.expected.author
      && change.lastStatus === res.expected.lastStatus
      && change.newStatus === 'In Production'),
  },
  {
    name: 'POST /auth/register -> auth-service (body is forwarded)', expect: 201,
    fn: () => request('POST', '/auth/register', { body: { email, password } }),
    after: (res) => { token = res.data?.token; },
  },
  { name: 'POST /auth/login with the same credentials', expect: 200, fn: () => request('POST', '/auth/login', { body: { email, password } }) },
  { name: 'GET /auth/me with token', expect: 200, fn: () => request('GET', '/auth/me', { token }) },
  // Only the webshop's staff can change an order. Order 999999 doesn't exist, so a staff token gets a 404 and nothing changes.
  { name: 'Changing an order without a token', expect: 401, fn: () => changeStatus() },
  { name: 'Changing an order as a user who is not staff', expect: 403, fn: () => changeStatus(token) },
  {
    name: 'Log in as the seeded staff account', expect: 200,
    fn: () => request('POST', '/auth/login', { body: { email: 'staff@example.com', password } }),
    check: (res) => res.data?.user?.role === 'STAFF',
    after: (res) => { staffToken = res.data?.token; },
  },
  { name: 'Changing an order as staff reaches the webshop-service', expect: 404, fn: () => changeStatus(staffToken) },
  { name: 'Unknown route', expect: 404, fn: () => request('GET', '/does-not-exist') },
];

async function runTests() {
  console.log('\nAPI GATEWAY SMOKE TEST\n');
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
      console.log(`Make sure the gateway is running at ${BASE} (npm run dev)\n`);
      process.exit(1);
    }
  }

  console.log(`\n${tests.length - failed}/${tests.length} passed\n`);
  process.exit(failed ? 1 : 0);
}

runTests();

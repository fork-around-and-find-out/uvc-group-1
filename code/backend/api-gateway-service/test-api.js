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
    name: 'GET /printz/incoming-shipments -> printz-service, which reads DHL', expect: 200,
    fn: () => request('GET', '/printz/incoming-shipments'),
    check: (res) => Array.isArray(res.data?.data),
  },
  {
    name: 'POST /printz/incoming-shipments/:id/reception -> printz-service, which confirms the delivery at DHL', expect: 200,
    fn: async () => {
      const shipment = { ...dhlOrder, route: 'warehouse - PRINTZ', printzOrderId: 1, expectedDeliveryDate: '2026-12-20' };
      const created = await request('POST', '/dhl/orders', { body: shipment });
      return request('POST', `/printz/incoming-shipments/${created.data?.data?.id}/reception`);
    },
    check: (res) => res.data?.data?.received === true && res.data.data.dhlStatus?.label === 'delivered',
  },
  {
    name: 'POST /auth/register -> auth-service (body is forwarded)', expect: 201,
    fn: () => request('POST', '/auth/register', { body: { email, password } }),
    after: (res) => { token = res.data?.token; },
  },
  { name: 'POST /auth/login with the same credentials', expect: 200, fn: () => request('POST', '/auth/login', { body: { email, password } }) },
  { name: 'GET /auth/me with token', expect: 200, fn: () => request('GET', '/auth/me', { token }) },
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

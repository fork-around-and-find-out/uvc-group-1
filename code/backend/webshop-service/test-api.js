#!/usr/bin/env node

/**
 * WEBSHOP-SERVICE API SMOKE TEST
 *
 * Run the server first: npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4008), or BASE_URL if set.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4008}`;

async function request(method, path, { body } = {}) {
  // A string body is sent as-is, so a test can send malformed JSON
  const payload = typeof body === 'string' ? body : body && JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: payload ? { 'Content-Type': 'application/json' } : {},
    body: payload,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON responses (e.g. an HTML error page) show up as text in a FAIL line
    data = text;
  }
  return { status: res.status, data };
}

// Every data and error response carries the same meta block (src/lib/apiResponse.ts)
const hasMeta = (res) => typeof res.data?.meta?.messageID === 'string' && res.data.meta.apiVersionNo === 1;
const isError = (code) => (res) => hasMeta(res) && res.data.error?.code === code;

// Add a test per endpoint as routes are added, e.g.
// { name: 'List customers', expect: 200, fn: () => request('GET', '/customers?limit=2'),
//   check: (res) => hasMeta(res) && Array.isArray(res.data.data) && res.data.meta.limit === 2 },
const tests = [
  {
    name: 'Health check', expect: 200,
    fn: () => request('GET', '/health'),
    check: (res) => res.data?.status === 'ok' && res.data.service === 'webshop-service',
  },
  {
    name: 'Malformed JSON body', expect: 400,
    fn: () => request('POST', '/health', { body: '{"username":' }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Unknown path', expect: 404,
    fn: () => request('GET', '/does-not-exist'),
    check: isError('NOT_FOUND'),
  },
];

async function runTests() {
  console.log('\nWEBSHOP-SERVICE API SMOKE TEST\n');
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

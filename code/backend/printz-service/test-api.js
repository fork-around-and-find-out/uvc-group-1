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
// The US-039 and US-040 tests create shipments, report a delay and check deliveries at DHL, so the DHL service must be running too
const DHL = process.env.DHL_SERVICE_URL || 'http://localhost:4004';

async function request(method, path, { body, base = BASE } = {}) {
  const res = await fetch(`${base}${path}`, {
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

// US-039: blank items on their way to a production order
const blankItemShipment = (printzOrderId) => ({
  gfuOrderId: 42,
  route: 'warehouse - PRINTZ',
  weightGrams: 1500,
  heightMillimeters: 200,
  widthMillimeters: 300,
  depthMillimeters: 100,
  printzOrderId,
  expectedDeliveryDate: '2026-12-20',
});
let shipmentId;
let unknownOrderShipmentId;
const incoming = () => request('GET', '/incoming-shipments');
const findShipment = (list, id) => list?.find((shipment) => shipment.dhlOrderId === id);

// US-040: PRINTZ confirms the blank items arrived
let receptionShipmentId;
let confirmed;
const confirmReception = (id) => request('POST', `/incoming-shipments/${id}/reception`);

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
    fn: () => request('POST', '/orders', { body: { gfuOrderId: 42 } }),
    check: (res) => res.data?.data?.gfuOrderId === 42 && res.data.data.statusId === 1,
  },
  { name: 'Create order without gfuOrderId returns 400', expect: 400, fn: () => request('POST', '/orders', { body: {} }) },
  {
    name: 'Change order status', expect: 200,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 2 } }),
    check: (res) => res.data?.data?.statusId === 2 && res.data.data.status?.id === 2,
  },
  {
    name: 'Change to unknown status returns 404', expect: 404,
    fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: { statusId: 99999 } }),
  },
  {
    name: 'Change status of unknown order returns 404', expect: 404,
    fn: () => request('POST', '/orders/99999/status', { body: { statusId: 1 } }),
  },
  { name: 'Change status without statusId returns 400', expect: 400, fn: async () => request('POST', `/orders/${await firstOrderId()}/status`, { body: {} }) },

  // US-039, criterion 1: each incoming shipment shows its production order, latest DHL status and expected delivery date
  {
    name: 'Set up: DHL ships blank items for a production order', expect: 201,
    fn: async () => request('POST', '/orders', { base: DHL, body: blankItemShipment(await firstOrderId()) }),
    after: (res) => { shipmentId = res.data?.data?.id; },
  },
  {
    name: 'Incoming shipments show production order, DHL status and expected delivery date', expect: 200,
    fn: incoming,
    check: (res) => {
      const shipment = findShipment(res.data?.data, shipmentId);
      return res.data.data.every((item) => typeof item.dhlStatus?.label === 'string' && 'expectedDeliveryDate' in item)
        && shipment?.productionOrder?.id === orderId
        && typeof shipment.productionOrder.status?.label === 'string'
        && shipment.dhlStatus.id === 1
        && shipment.expectedDeliveryDate === '2026-12-20T00:00:00.000Z'
        && shipment.delayed === false;
    },
  },
  {
    name: 'Incoming shipments show the latest DHL status', expect: 200,
    fn: async () => {
      await request('POST', `/orders/${shipmentId}/status`, { base: DHL, body: { statusId: 3 } });
      return incoming();
    },
    check: (res) => findShipment(res.data?.data, shipmentId)?.dhlStatus?.label === 'shipped',
  },
  {
    name: 'Shipment for a production order PRINTZ does not know has no production order', expect: 200,
    fn: async () => {
      const created = await request('POST', '/orders', { base: DHL, body: blankItemShipment(99999) });
      unknownOrderShipmentId = created.data?.data?.id;
      return incoming();
    },
    check: (res) => {
      const shipment = findShipment(res.data?.data, unknownOrderShipmentId);
      return shipment?.printzOrderId === 99999 && shipment.productionOrder === null;
    },
  },
  {
    name: 'Production order lists the shipments on their way to it', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => Array.isArray(res.data?.data?.incomingShipments)
      && res.data.data.incomingShipments.every((shipment) => shipment.printzOrderId === orderId)
      && findShipment(res.data.data.incomingShipments, shipmentId)?.expectedDeliveryDate === '2026-12-20T00:00:00.000Z',
  },

  // US-039, criterion 2: a delay from DHL updates the expected delivery date and shows on the production order
  {
    name: 'Set up: DHL reports a 3-day delay', expect: 200,
    fn: () => request('POST', `/orders/${shipmentId}/delay`, { base: DHL, body: { delayDays: 3, reason: 'Storm at the hub' } }),
  },
  {
    name: 'Delay shows on the production order with the new expected delivery date', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => {
      const shipment = findShipment(res.data?.data?.incomingShipments, shipmentId);
      return shipment?.expectedDeliveryDate === '2026-12-23T00:00:00.000Z'
        && shipment.delayed === true && shipment.reportedDelayDays === 3 && shipment.delayReason === 'Storm at the hub';
    },
  },
  {
    name: 'Delay shows in the incoming shipments too', expect: 200,
    fn: incoming,
    check: (res) => {
      const shipment = findShipment(res.data?.data, shipmentId);
      return shipment?.expectedDeliveryDate === '2026-12-23T00:00:00.000Z' && shipment.delayed === true;
    },
  },

  // US-040, criterion 1: PRINTZ can confirm reception of an incoming blank-item shipment
  {
    name: 'Set up: DHL ships blank items that are on their way', expect: 201,
    fn: async () => {
      const created = await request('POST', '/orders', { base: DHL, body: blankItemShipment(await firstOrderId()) });
      receptionShipmentId = created.data?.data?.id;
      await request('POST', `/orders/${receptionShipmentId}/status`, { base: DHL, body: { statusId: 3 } });
      return created;
    },
  },
  {
    name: 'A shipment on its way is not received yet', expect: 200,
    fn: incoming,
    check: (res) => {
      const shipment = findShipment(res.data?.data, receptionShipmentId);
      return shipment?.received === false && shipment.receivedAt === null && shipment.receivedAtCet === null;
    },
  },
  {
    name: 'PRINTZ confirms reception of the shipment', expect: 200,
    fn: () => confirmReception(receptionShipmentId),
    check: (res) => res.data?.data?.dhlOrderId === receptionShipmentId && res.data.data.received === true,
    after: (res) => { confirmed = res.data?.data; },
  },

  // US-040, criterion 2: confirming sets the DHL order to "delivered" and stores a CET timestamp
  {
    name: 'The confirmed shipment is delivered at DHL with the time it was confirmed', expect: 200,
    fn: () => request('GET', `/orders/${receptionShipmentId}`, { base: DHL }),
    check: (res) => res.data?.data?.orderStatus?.label === 'delivered'
      && Math.abs(Date.parse(res.data.data.deliveredAt) - Date.now()) < 60_000
      && res.data.data.deliveredAt === confirmed?.receivedAt,
  },
  {
    name: 'The confirmation time is also given in CET', expect: 200,
    fn: incoming,
    check: (res) => {
      const shipment = findShipment(res.data?.data, receptionShipmentId);
      const cet = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'long', timeZone: 'Europe/Amsterdam' })
        .format(new Date(confirmed?.receivedAt));
      return shipment?.dhlStatus?.label === 'delivered' && shipment.received === true
        && shipment.receivedAtCet === cet && /CES?T$/.test(cet);
    },
  },
  {
    name: 'The production order shows the shipment as received', expect: 200,
    fn: async () => request('GET', `/orders/${await firstOrderId()}`),
    check: (res) => findShipment(res.data?.data?.incomingShipments, receptionShipmentId)?.received === true,
  },

  // US-040, criterion 3: a shipment can only be confirmed once, and only while it is on its way to PRINTZ
  {
    name: 'Confirming the same shipment again returns 409', expect: 409,
    fn: () => confirmReception(receptionShipmentId),
    check: (res) => res.data?.error?.code === 'CONFLICT' && res.data.error.message.includes('already confirmed'),
  },
  {
    name: 'Confirming a cancelled shipment returns 409', expect: 409,
    fn: async () => {
      const created = await request('POST', '/orders', { base: DHL, body: blankItemShipment(await firstOrderId()) });
      await request('POST', `/orders/${created.data?.data?.id}/status`, { base: DHL, body: { statusId: 5 } });
      return confirmReception(created.data?.data?.id);
    },
    check: (res) => res.data?.error?.message.includes('cancelled'),
  },
  {
    name: 'Confirming a DHL order that is not on its way to PRINTZ returns 404', expect: 404,
    fn: async () => {
      const toCustomer = { ...blankItemShipment(undefined), route: 'PRINTZ - customer' };
      const created = await request('POST', '/orders', { base: DHL, body: toCustomer });
      return confirmReception(created.data?.data?.id);
    },
  },
  { name: 'Confirming an unknown shipment returns 404', expect: 404, fn: () => confirmReception(99999) },
  { name: 'Confirming with an invalid shipment id returns 400', expect: 400, fn: () => confirmReception('abc') },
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

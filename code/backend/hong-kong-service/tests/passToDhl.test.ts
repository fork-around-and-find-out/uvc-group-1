import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert';
import { statusUpdateService } from '../src/services/StatusUpdateService.js';

// Fakes DHL, which has the given shipments; gives back the requests it gets
function fakeDhl(shipments: object[] | null) {
  const requests: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    requests.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === 'POST') return new Response('{}', { status: 201 });
    if (shipments === null) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ data: shipments }));
  });
  return requests;
}

afterEach(() => mock.restoreAll());

test('books a shipment at DHL that weighs 250 g per product', async () => {
  const requests = fakeDhl([]);
  await statusUpdateService.passToDhl(100005, 200, true);

  const { body } = requests.find(({ method }) => method === 'POST')!;
  assert.strictEqual(body?.gfuOrderId, 100005);
  assert.strictEqual(body?.route, 'Hong Kong - warehouse');
  assert.strictEqual(body?.weightGrams, 50000);
  assert.strictEqual(body?.fragile, true);
});

test('does not book a second shipment for the same order', async () => {
  const requests = fakeDhl([{ id: 9, gfuOrderId: 100005 }]);
  await statusUpdateService.passToDhl(100005, 200, false);

  assert.deepStrictEqual(requests.map(({ method }) => method), ['GET']);
  assert.ok(requests[0].url.endsWith('/orders?route=Hong+Kong+-+warehouse&gfuOrderId=100005'));
});

test('still tries to book it when DHL does not answer whether it has the order', async () => {
  const requests = fakeDhl(null);
  await statusUpdateService.passToDhl(100005, 200, false);

  assert.deepStrictEqual(requests.map(({ method }) => method), ['GET', 'POST']);
});

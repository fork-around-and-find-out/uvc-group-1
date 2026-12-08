import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { orderService } from '../src/services/OrderService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { DHL_SERVICE_URL, HONG_KONG_SERVICE_URL } from './testEnv.js';

// The id Hong Kong gives its 'Received' status in these tests
const HONG_KONG_RECEIVED_ID = 7;

interface FetchCall {
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Fakes DHL and Hong Kong; every request the service makes is recorded in `calls`
let calls: FetchCall[];
const mockServices = (answer?: (url: string) => Response | Promise<Response>) => {
  calls = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });

    if (answer) return answer(url);
    if (url === `${HONG_KONG_SERVICE_URL}/statuses`) {
      return json(200, { data: [{ id: HONG_KONG_RECEIVED_ID, label: 'Received' }] });
    }
    return json(201, { data: { id: 1 } });
  });
};

const dhlOrders = () => calls.filter((c) => c.url === `${DHL_SERVICE_URL}/orders`);
const hongKongOrders = () => calls.filter((c) => c.url === `${HONG_KONG_SERVICE_URL}/orders`);

beforeEach(async () => {
  await prisma.order.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.orderStatus.deleteMany();

  await prisma.orderStatus.createMany({
    data: [
      { id: 1, label: 'Received', description: 'Order received', delay: 0 },
      { id: 2, label: 'Processing', description: 'Order is being processed', delay: 0 },
    ],
  });
  await prisma.stock.createMany({
    data: [
      { sku: 'WITH-THRESHOLD', quantity: 25, threshold: 10 },
      { sku: 'NO-THRESHOLD', quantity: 12, threshold: null },
    ],
  });

  // The service logs when another service fails; keep the test output clean
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockServices();
});

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

describe('creating a warehouse order', () => {
  describe('when the stock covers the order and the threshold', () => {
    it('sends the order to DHL and not to Hong Kong', async () => {
      // 25 in stock covers 15 ordered + 10 threshold exactly
      await orderService.create({ id: 100001, sku: 'WITH-THRESHOLD', quantity: 15 });

      expect(hongKongOrders()).toHaveLength(0);
      expect(dhlOrders()).toHaveLength(1);

      const dhl = dhlOrders()[0];
      expect(dhl.method).toBe('POST');
      expect(dhl.body).toMatchObject({ gfuOrderId: 100001, route: 'warehouse - PRINTZ' });
      for (const field of ['weightGrams', 'heightMillimeters', 'widthMillimeters', 'depthMillimeters']) {
        expect(Number.isInteger(dhl.body?.[field])).toBe(true);
        expect(dhl.body?.[field]).toBeGreaterThan(0);
      }
    });

    it('treats a missing threshold as 0', async () => {
      await orderService.create({ id: 100002, sku: 'NO-THRESHOLD', quantity: 12 });

      expect(dhlOrders()).toHaveLength(1);
      expect(hongKongOrders()).toHaveLength(0);
    });
  });

  describe('when the stock does not cover the order and the threshold', () => {
    it('orders the shortfall of the same SKU from Hong Kong and not from DHL', async () => {
      // 25 in stock, 16 ordered + 10 threshold = 26 needed, so 1 short
      await orderService.create({ id: 100003, sku: 'WITH-THRESHOLD', quantity: 16 });

      expect(dhlOrders()).toHaveLength(0);
      expect(hongKongOrders()).toHaveLength(1);
      expect(hongKongOrders()[0]).toMatchObject({
        method: 'POST',
        body: { gfuOrderId: 100003, statusId: HONG_KONG_RECEIVED_ID, sku: 'WITH-THRESHOLD', quantity: 1 },
      });
    });

    it('orders enough to cover the whole order when there is no threshold', async () => {
      // 12 in stock, 20 ordered, so 8 short
      await orderService.create({ id: 100004, sku: 'NO-THRESHOLD', quantity: 20 });

      expect(hongKongOrders()[0].body).toMatchObject({ sku: 'NO-THRESHOLD', quantity: 8 });
    });
  });

  describe('the order in the warehouse database', () => {
    it('is saved with the Received status', async () => {
      const order = await orderService.create({ id: 100005, sku: 'WITH-THRESHOLD', quantity: 5 });

      expect(order).toMatchObject({ id: 100005, sku: 'WITH-THRESHOLD', quantity: 5, status: { label: 'Received' } });
      expect(await prisma.order.findUnique({ where: { id: 100005 } })).toMatchObject({ statusId: 1 });
    });

    it('is still saved when DHL cannot be reached', async () => {
      mockServices(() => Promise.reject(new TypeError('fetch failed')));

      await expect(orderService.create({ id: 100006, sku: 'WITH-THRESHOLD', quantity: 1 })).resolves.toMatchObject({ id: 100006 });
      expect(await prisma.order.count({ where: { id: 100006 } })).toBe(1);
    });

    it('is still saved when Hong Kong answers with an error', async () => {
      mockServices(() => json(500, { error: { code: 'INTERNAL_ERROR', message: 'Something broke' } }));

      await expect(orderService.create({ id: 100007, sku: 'WITH-THRESHOLD', quantity: 100 })).resolves.toMatchObject({ id: 100007 });
      expect(await prisma.order.count({ where: { id: 100007 } })).toBe(1);
    });
  });

  describe('when the order cannot be created', () => {
    it('rejects a GFU order id that already exists with a 409 and sends nothing', async () => {
      await orderService.create({ id: 100008, sku: 'WITH-THRESHOLD', quantity: 1 });
      mockServices();

      await expect(orderService.create({ id: 100008, sku: 'WITH-THRESHOLD', quantity: 1 })).rejects.toMatchObject({ status: 409 });
      expect(calls).toHaveLength(0);
    });

    it('rejects an unknown SKU with a 404, saves nothing and sends nothing', async () => {
      const result = orderService.create({ id: 100009, sku: 'DOES-NOT-EXIST', quantity: 1 });

      await expect(result).rejects.toBeInstanceOf(HttpError);
      await expect(result).rejects.toMatchObject({ status: 404 });
      expect(await prisma.order.count({ where: { id: 100009 } })).toBe(0);
      expect(calls).toHaveLength(0);
    });
  });
});

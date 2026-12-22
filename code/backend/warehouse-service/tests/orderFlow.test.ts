import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { orderService } from '../src/services/OrderService.js';
import { purchaseOrderService } from '../src/services/PurchaseOrderService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { DHL_SERVICE_URL, CONTROL_TOWER_SERVICE_URL } from './testEnv.js';

interface FetchCall {
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Fakes DHL and the Control Tower; every request the service makes is recorded in `calls`.
// Without an answer of its own, the Control Tower has the purchase orders the warehouse made so far.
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
    if (url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders` && init?.method !== 'POST') {
      return json(200, { data: purchaseOrders().map((c) => ({ ...c.body, status: 'Confirmed' })) });
    }
    return json(201, { data: { id: 1 } });
  });
};

const dhlOrders = () => calls.filter((c) => c.url === `${DHL_SERVICE_URL}/orders`);
// The purchase orders the warehouse made; it also asks for the list, to see what is already on its way
const purchaseOrders = () => calls.filter((c) => c.method === 'POST' && c.url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders`);
// The status changes sent to the Control Tower
const statusChanges = () => calls.filter((c) => c.url === `${CONTROL_TOWER_SERVICE_URL}/status-changes`);
// The products reported to the Control Tower for a stock task
const stockTasks = () => calls.filter((c) => c.method === 'POST' && c.url === `${CONTROL_TOWER_SERVICE_URL}/stock-tasks`);

// An order with one part; the part gets the order's id, like the seeded orders
const singlePart = (id: number, sku: string, quantity: number) => ({ id, parts: [{ id, sku, quantity }] });

beforeEach(async () => {
  await prisma.order.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.orderStatus.deleteMany();

  await prisma.orderStatus.createMany({
    data: [
      { id: 1, label: 'Received', description: 'Order received', delay: 0 },
      { id: 4, label: 'Picking', description: 'Order is being picked', delay: 2 },
      { id: 5, label: 'Packed', description: 'Order has been packed', delay: 0 },
      { id: 6, label: 'Ready for pickup', description: 'Order is now waiting for DHL pickup', delay: 0 },
      { id: 7, label: 'Delayed', description: 'Order is delayed', delay: 2 },
    ],
  });
  await prisma.stock.createMany({
    data: [
      { sku: 'WITH-THRESHOLD', quantity: 25, threshold: 10 },
      // No threshold given, so it gets the default of 0
      { sku: 'NO-THRESHOLD', quantity: 12 },
      { sku: 'FRAGILE', quantity: 10, fragile: true },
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
  const stockOf = async (sku: string) => (await prisma.stock.findUniqueOrThrow({ where: { sku } })).quantity;

  describe('when the stock covers the order', () => {
    it('does not reorder it while the stock stays at or above the threshold, and does not send it to DHL yet', async () => {
      // 25 in stock, 15 ordered: 10 left, exactly the threshold
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 15));

      expect(purchaseOrders()).toHaveLength(0);
      expect(dhlOrders()).toHaveLength(0);
    });

    it('reorders up to the threshold when the order leaves the stock below it', async () => {
      // 25 in stock covers 20 ordered, but only 5 are left, below the threshold of 10
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 20));

      expect(purchaseOrders()).toHaveLength(1);
      expect(purchaseOrders()[0]).toMatchObject({ method: 'POST', body: { sku: 'WITH-THRESHOLD', quantity: 5 } });
      expect(dhlOrders()).toHaveLength(0);
    });

    it('does not give that reorder the order id, also when it is as large as the order', async () => {
      // Exactly the threshold in stock: 4 ordered leaves 6, so 4 are reordered, the same number as the order
      await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 10 } });
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 4));

      expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 4 }]);
    });

    it('reorders only what is not on its way yet when the stock was already below the threshold', async () => {
      // 5 left, so 5 are reordered; then 3 left, so 2 more
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 20));
      await orderService.create(singlePart(100002, 'WITH-THRESHOLD', 2));

      expect(purchaseOrders().map((c) => c.body)).toEqual([
        { sku: 'WITH-THRESHOLD', quantity: 5 },
        { sku: 'WITH-THRESHOLD', quantity: 2 },
      ]);
      expect(await stockOf('WITH-THRESHOLD')).toBe(3);
    });

    it('reorders a product that was below its threshold without a purchase order', async () => {
      // Like the seeded products that are low on stock
      await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 6 } });
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 1));

      expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 5 }]);
    });

    it('reorders a product the order has in two parts once', async () => {
      await orderService.create({
        id: 100001,
        parts: [
          { id: 1, sku: 'WITH-THRESHOLD', quantity: 10 },
          { id: 2, sku: 'WITH-THRESHOLD', quantity: 10 },
        ],
      });

      expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 5 }]);
    });

    it('still saves the order, with a 502 error, when the Control Tower cannot be reached for the reorder', async () => {
      mockServices(() => Promise.reject(new TypeError('fetch failed')));

      await expect(orderService.create(singlePart(100001, 'WITH-THRESHOLD', 20))).rejects.toMatchObject({ status: 502 });
      expect(await prisma.order.count({ where: { id: 100001 } })).toBe(1);
      expect(await stockOf('WITH-THRESHOLD')).toBe(5);
    });

    it('subtracts the ordered quantity from the stock', async () => {
      await orderService.create(singlePart(100001, 'WITH-THRESHOLD', 20));

      expect(await stockOf('WITH-THRESHOLD')).toBe(5);
    });

    it('accepts an order that takes exactly all of the stock', async () => {
      await orderService.create(singlePart(100002, 'NO-THRESHOLD', 12));

      expect(purchaseOrders()).toHaveLength(0);
      expect(await stockOf('NO-THRESHOLD')).toBe(0);
    });

    it('checks each order against the stock left by the orders before it', async () => {
      await orderService.create(singlePart(100010, 'WITH-THRESHOLD', 20));
      await orderService.create(singlePart(100011, 'WITH-THRESHOLD', 20));

      // The first leaves 5, below the threshold of 10; the second is 15 short of the 5 left. Its 20 are all for that
      // order, so the 5 that are on their way are still enough for the threshold
      expect(purchaseOrders().map((c) => c.body)).toEqual([
        { sku: 'WITH-THRESHOLD', quantity: 5 },
        { sku: 'WITH-THRESHOLD', quantity: 20, orderId: 100011, shortfall: 15 },
      ]);
      expect(await stockOf('WITH-THRESHOLD')).toBe(5);
    });
  });

  describe('when the stock does not cover the order', () => {
    it('asks the Control Tower to reorder the full quantity for this order and does not send it to DHL', async () => {
      // 25 in stock, 26 ordered
      await orderService.create(singlePart(100003, 'WITH-THRESHOLD', 26));

      expect(dhlOrders()).toHaveLength(0);
      expect(purchaseOrders()).toHaveLength(1);
      expect(purchaseOrders()[0]).toMatchObject({ method: 'POST', body: { sku: 'WITH-THRESHOLD', quantity: 26, orderId: 100003, shortfall: 1 } });
    });

    it('also refills the stock when that is below its threshold, as the order takes all of its own purchase order', async () => {
      await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 6 } });
      await orderService.create(singlePart(100003, 'WITH-THRESHOLD', 26));

      expect(purchaseOrders().map((c) => c.body)).toEqual([
        { sku: 'WITH-THRESHOLD', quantity: 26, orderId: 100003, shortfall: 20 },
        { sku: 'WITH-THRESHOLD', quantity: 4 },
      ]);
    });

    it('leaves the stock unchanged', async () => {
      await orderService.create(singlePart(100004, 'NO-THRESHOLD', 20));

      expect(purchaseOrders()[0].body).toMatchObject({ sku: 'NO-THRESHOLD', quantity: 20 });
      expect(await stockOf('NO-THRESHOLD')).toBe(12);
    });
  });

  describe('when the order has several parts', () => {
    it('takes every part out of stock and reorders nothing when the stock covers all of them', async () => {
      await orderService.create({
        id: 100020,
        parts: [
          { id: 1, sku: 'WITH-THRESHOLD', quantity: 5 },
          { id: 2, sku: 'NO-THRESHOLD', quantity: 2 },
        ],
      });

      expect(purchaseOrders()).toHaveLength(0);
      expect(await stockOf('WITH-THRESHOLD')).toBe(20);
      expect(await stockOf('NO-THRESHOLD')).toBe(10);
    });

    it('reorders only the short parts through the Control Tower', async () => {
      await orderService.create({
        id: 100021,
        parts: [
          { id: 3, sku: 'WITH-THRESHOLD', quantity: 5 },
          { id: 4, sku: 'NO-THRESHOLD', quantity: 50 },
        ],
      });

      expect(dhlOrders()).toHaveLength(0);
      expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'NO-THRESHOLD', quantity: 50, orderId: 100021, shortfall: 38 }]);
      expect(await stockOf('WITH-THRESHOLD')).toBe(20);
      expect(await stockOf('NO-THRESHOLD')).toBe(12);
    });

    it('saves every part with the order', async () => {
      await orderService.create({
        id: 100022,
        parts: [
          { id: 5, sku: 'WITH-THRESHOLD', quantity: 1 },
          { id: 6, sku: 'WITH-THRESHOLD', quantity: 2 },
        ],
      });

      const parts = await prisma.orderPart.findMany({ where: { orderId: 100022 }, orderBy: { id: 'asc' } });
      expect(parts).toMatchObject([
        { id: 5, sku: 'WITH-THRESHOLD', quantity: 1 },
        { id: 6, sku: 'WITH-THRESHOLD', quantity: 2 },
      ]);
    });
  });

  describe('the order in the warehouse database', () => {
    it('is saved with the Received status', async () => {
      const order = await orderService.create(singlePart(100005, 'WITH-THRESHOLD', 5));

      expect(order).toMatchObject({
        id: 100005,
        parts: [{ id: 100005, sku: 'WITH-THRESHOLD', quantity: 5 }],
        status: { label: 'Received' },
      });
      expect(await prisma.order.findUnique({ where: { id: 100005 } })).toMatchObject({ statusId: 1 });
    });

    it('is still saved, with a 502 error, when the Control Tower cannot be reached', async () => {
      mockServices(() => Promise.reject(new TypeError('fetch failed')));

      await expect(orderService.create(singlePart(100006, 'WITH-THRESHOLD', 100))).rejects.toMatchObject({ status: 502 });
      expect(await prisma.order.count({ where: { id: 100006 } })).toBe(1);
    });

    it('is still saved, with a 502 error, when the Control Tower answers with an error', async () => {
      mockServices(() => json(500, { error: { code: 'INTERNAL_ERROR', message: 'Something broke' } }));

      await expect(orderService.create(singlePart(100007, 'WITH-THRESHOLD', 100))).rejects.toMatchObject({ status: 502 });
      expect(await prisma.order.count({ where: { id: 100007 } })).toBe(1);
    });
  });

  describe('telling the Control Tower that the warehouse has the order', () => {
    it('sends Received, after the processed of the webshop, with Warehouse as the author', async () => {
      await orderService.create(singlePart(100040, 'WITH-THRESHOLD', 5));

      expect(statusChanges()).toHaveLength(1);
      expect(statusChanges()[0]).toMatchObject({
        method: 'POST',
        body: { orderId: 100040, author: 'Warehouse', lastStatus: 'processed', newStatus: 'Received', delayDays: 0 },
      });
    });

    it('sends it for an order that waits for stock too, also when the reorder fails', async () => {
      mockServices((url) => (url.endsWith('/purchase-orders') ? json(500, { error: {} }) : json(201, { data: { id: 1 } })));

      await expect(orderService.create(singlePart(100041, 'WITH-THRESHOLD', 26))).rejects.toMatchObject({ status: 502 });
      expect(statusChanges().map((c) => c.body?.newStatus)).toEqual(['Received']);
    });

    it('still takes the order, and reorders its stock, when the Control Tower does not accept it', async () => {
      mockServices((url) =>
        url.endsWith('/status-changes') ? json(404, { error: { message: 'Order not found' } }) : json(201, { data: { id: 1 } }),
      );

      const order = await orderService.create(singlePart(100042, 'WITH-THRESHOLD', 26));

      expect(order.status.label).toBe('Received');
      expect(purchaseOrders()).toHaveLength(1);
    });
  });

  describe('when the order cannot be created', () => {
    it('rejects a GFU order id that already exists with a 409 and sends nothing', async () => {
      await orderService.create(singlePart(100008, 'WITH-THRESHOLD', 1));
      mockServices();

      await expect(orderService.create(singlePart(100008, 'WITH-THRESHOLD', 1))).rejects.toMatchObject({ status: 409 });
      expect(calls).toHaveLength(0);
    });

    it('rejects an order part that already belongs to an order with a 409 and sends nothing', async () => {
      await orderService.create({ id: 100030, parts: [{ id: 7, sku: 'WITH-THRESHOLD', quantity: 1 }] });
      mockServices();

      await expect(orderService.create({ id: 100031, parts: [{ id: 7, sku: 'WITH-THRESHOLD', quantity: 1 }] })).rejects.toMatchObject({ status: 409 });
      expect(await prisma.order.count({ where: { id: 100031 } })).toBe(0);
      expect(calls).toHaveLength(0);
    });

    it('rejects an order with an unknown SKU in any part, saves nothing and sends nothing', async () => {
      const result = orderService.create({
        id: 100032,
        parts: [
          { id: 8, sku: 'WITH-THRESHOLD', quantity: 1 },
          { id: 9, sku: 'DOES-NOT-EXIST', quantity: 1 },
        ],
      });

      await expect(result).rejects.toMatchObject({ status: 404 });
      expect(await prisma.order.count({ where: { id: 100032 } })).toBe(0);
      expect(await stockOf('WITH-THRESHOLD')).toBe(25);
      expect(calls).toHaveLength(0);
    });

    it('rejects an unknown SKU with a 404, saves nothing and sends nothing', async () => {
      const result = orderService.create(singlePart(100009, 'DOES-NOT-EXIST', 1));

      await expect(result).rejects.toBeInstanceOf(HttpError);
      await expect(result).rejects.toMatchObject({ status: 404 });
      expect(await prisma.order.count({ where: { id: 100009 } })).toBe(0);
      expect(calls).toHaveLength(0);
    });
  });
});

describe('changing the status of a warehouse order', () => {
  // A saved order at the Received status, without calling the other services
  beforeEach(async () => {
    await prisma.order.create({
      data: { id: 200001, statusId: 1, parts: { create: [{ id: 200001, sku: 'WITH-THRESHOLD', quantity: 1 }] } },
    });
  });

  it('sends the status change to the Control Tower with Warehouse as the author', async () => {
    await orderService.changeStatus(200001, 5);

    expect(statusChanges()).toHaveLength(1);
    expect(statusChanges()[0]).toMatchObject({
      method: 'POST',
      body: { orderId: 200001, author: 'Warehouse', lastStatus: 'Received', newStatus: 'Packed', delayDays: 0 },
    });
  });

  it('sends the delay of the new status with the status change', async () => {
    // Picking has a delay of 2 days in these tests
    await orderService.changeStatus(200001, 4);

    expect(statusChanges()[0].body).toMatchObject({ newStatus: 'Picking', delayDays: 2 });
  });

  it('does not send the order to DHL before it is ready for pickup', async () => {
    await orderService.changeStatus(200001, 4);
    await orderService.changeStatus(200001, 5);

    expect(dhlOrders()).toHaveLength(0);
  });

  it('sends the order to DHL once it is ready for pickup', async () => {
    await orderService.changeStatus(200001, 6);

    expect(dhlOrders()).toHaveLength(1);
    const dhl = dhlOrders()[0];
    expect(dhl.method).toBe('POST');
    expect(dhl.body).toMatchObject({ gfuOrderId: 200001, route: 'warehouse - PRINTZ', fragile: false });
  });

  it('books a parcel that weighs 250 g per product: a box, or a pallet for more than 40 products', async () => {
    await prisma.order.create({
      data: {
        id: 200002,
        statusId: 1,
        parts: { create: [{ id: 200002, sku: 'NO-THRESHOLD', quantity: 39 }, { id: 200003, sku: 'FRAGILE', quantity: 1 }] },
      },
    });
    await prisma.order.create({
      data: { id: 200003, statusId: 1, parts: { create: [{ id: 200004, sku: 'NO-THRESHOLD', quantity: 41 }] } },
    });

    await orderService.changeStatus(200002, 6);
    await orderService.changeStatus(200003, 6);

    expect(dhlOrders()[0].body).toMatchObject({ weightGrams: 10000, heightMillimeters: 400, widthMillimeters: 600, depthMillimeters: 400 });
    expect(dhlOrders()[1].body).toMatchObject({ weightGrams: 10250, heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200 });
  });

  it('sends the order to DHL as fragile when one of its products is fragile', async () => {
    await prisma.order.create({
      data: {
        id: 200002,
        statusId: 1,
        parts: { create: [{ id: 200002, sku: 'NO-THRESHOLD', quantity: 1 }, { id: 200003, sku: 'FRAGILE', quantity: 1 }] },
      },
    });

    await orderService.changeStatus(200002, 6);

    expect(dhlOrders()[0].body).toMatchObject({ gfuOrderId: 200002, fragile: true });
  });

  it('refuses the status the order already has, so DHL is booked once', async () => {
    await orderService.changeStatus(200001, 6);
    await expect(orderService.changeStatus(200001, 6)).rejects.toMatchObject({ status: 409 });

    expect(dhlOrders()).toHaveLength(1);
  });

  it('adds a delay once: choosing Delayed again is refused, a new delay later is not', async () => {
    await orderService.changeStatus(200001, 7);
    await expect(orderService.changeStatus(200001, 7)).rejects.toMatchObject({ status: 409 });
    expect(statusChanges()).toHaveLength(1);

    await orderService.changeStatus(200001, 5);
    await orderService.changeStatus(200001, 7);
    expect(statusChanges().map(({ body }) => body?.delayDays)).toEqual([2, 0, 2]);
  });

  it('only lets an order that waits for stock be delayed: a 409 for picking, packing and shipping it', async () => {
    await prisma.orderPart.update({ where: { id: 200001 }, data: { inStock: false } });

    for (const statusId of [4, 5, 6]) {
      await expect(orderService.changeStatus(200001, statusId)).rejects.toMatchObject({ status: 409 });
    }
    expect(calls).toHaveLength(0);
    expect((await orderService.getById(200001)).status.label).toBe('Received');

    await orderService.changeStatus(200001, 7);
    await orderService.changeStatus(200001, 1);
    expect((await orderService.getById(200001)).status.label).toBe('Received');
  });

  it('rejects an unknown status with a 404 and sends nothing', async () => {
    await expect(orderService.changeStatus(200001, 99)).rejects.toMatchObject({ status: 404 });
    expect(calls).toHaveLength(0);
  });
});

describe('confirming the reception of a purchase order', () => {
  const stockOf = async (sku: string) => (await prisma.stock.findUniqueOrThrow({ where: { sku } })).quantity;
  const receptions = () => calls.filter((c) => c.url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/300001/status`);

  // The Control Tower has purchase order 300001, and others that are still on their way; every other request gets a 201
  const mockControlTower = (purchaseOrder: Record<string, unknown>, onTheirWay: Record<string, unknown>[] = []) =>
    mockServices((url) => {
      if (url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/300001`) {
        return json(200, { data: { id: 300001, expectedArrival: '2026-12-20T13:00:00+01:00', ...purchaseOrder } });
      }
      // By the time the warehouse asks for the list, it has received 300001
      if (url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders`) {
        return json(200, { data: [{ ...purchaseOrder, status: 'Received' }, ...onTheirWay] });
      }
      return json(201, { data: { id: 1 } });
    });

  it('sends Received to the Control Tower with Warehouse as the author', async () => {
    mockControlTower({ sku: 'NO-THRESHOLD', quantity: 30, status: 'Delivered' });

    await purchaseOrderService.confirmReception(300001);

    expect(receptions()).toHaveLength(1);
    expect(receptions()[0]).toMatchObject({
      method: 'POST',
      body: { author: 'Warehouse', status: 'Received', delayDays: 0, expectedArrival: '2026-12-20T13:00:00+01:00' },
    });
  });

  it('adds the full ordered quantity to the stock', async () => {
    mockControlTower({ sku: 'NO-THRESHOLD', quantity: 30, status: 'Delivered' });

    const reception = await purchaseOrderService.confirmReception(300001);

    expect(await stockOf('NO-THRESHOLD')).toBe(42);
    expect(reception).toMatchObject({ sku: 'NO-THRESHOLD', quantity: 30, stock: { quantity: 42 }, startedOrders: [] });
  });

  it('starts an order that was waiting for the stock at Picking', async () => {
    // 25 in stock, 26 ordered: the part waits for the purchase order
    await orderService.create(singlePart(300010, 'WITH-THRESHOLD', 26));
    expect(await prisma.orderPart.findUnique({ where: { id: 300010 } })).toMatchObject({ inStock: false });
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 26, status: 'Delivered' });

    const reception = await purchaseOrderService.confirmReception(300001);

    expect(reception.startedOrders).toEqual([300010]);
    expect(await stockOf('WITH-THRESHOLD')).toBe(25);
    expect(await prisma.orderPart.findUnique({ where: { id: 300010 } })).toMatchObject({ inStock: true });
    expect((await orderService.getById(300010)).status.label).toBe('Picking');
    expect(statusChanges()[0].body).toMatchObject({ orderId: 300010, lastStatus: 'Received', newStatus: 'Picking' });
  });

  it('gives the stock to the oldest waiting order first', async () => {
    await orderService.create(singlePart(300011, 'WITH-THRESHOLD', 26));
    await orderService.create(singlePart(300012, 'WITH-THRESHOLD', 26));
    // 25 + 26 = 51: enough for one of the two
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 26, status: 'Delivered' });

    const reception = await purchaseOrderService.confirmReception(300001);

    expect(reception.startedOrders).toEqual([300011]);
    expect(await stockOf('WITH-THRESHOLD')).toBe(25);
    expect((await orderService.getById(300012)).status.label).toBe('Received');
  });

  it('gives the stock to a waiting B2B order before an older B2C order (US-014)', async () => {
    await orderService.create({ ...singlePart(300013, 'WITH-THRESHOLD', 26), customerType: 'B2C' });
    await orderService.create({ ...singlePart(300014, 'WITH-THRESHOLD', 26), customerType: 'B2B' });
    // 25 + 26 = 51: enough for one of the two
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 26, status: 'Delivered' });

    const reception = await purchaseOrderService.confirmReception(300001);

    expect(reception.startedOrders).toEqual([300014]);
    expect((await orderService.getById(300013)).status.label).toBe('Received');
  });

  it('gives the stock to the oldest of two waiting B2B orders first', async () => {
    await orderService.create({ ...singlePart(300015, 'WITH-THRESHOLD', 26), customerType: 'B2B' });
    await orderService.create({ ...singlePart(300016, 'WITH-THRESHOLD', 26), customerType: 'B2B' });
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 26, status: 'Delivered' });

    const reception = await purchaseOrderService.confirmReception(300001);

    expect(reception.startedOrders).toEqual([300015]);
  });

  it('reorders up to the threshold when the stock is still below it', async () => {
    // 2 in stock + 3 received = 5, and the threshold is 10
    await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 2 } });
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 3, status: 'Delivered' });

    await purchaseOrderService.confirmReception(300001);

    expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 5 }]);
  });

  it('does not reorder what is already on its way, or another product', async () => {
    await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 2 } });
    mockControlTower({ sku: 'WITH-THRESHOLD', quantity: 3, status: 'Delivered' }, [
      { sku: 'WITH-THRESHOLD', quantity: 4, status: 'Confirmed' },
      { sku: 'NO-THRESHOLD', quantity: 100, status: 'In transit' },
    ]);

    await purchaseOrderService.confirmReception(300001);

    // 5 in stock + 4 on their way = 9
    expect(purchaseOrders().map((c) => c.body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 1 }]);
  });

  it('is still received when the refill can not be reordered', async () => {
    await prisma.stock.update({ where: { sku: 'WITH-THRESHOLD' }, data: { quantity: 2 } });
    mockServices((url) => {
      if (url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders`) return json(500, { error: { message: 'Something broke' } });
      return json(200, { data: { id: 300001, sku: 'WITH-THRESHOLD', quantity: 3, status: 'Delivered', expectedArrival: null } });
    });

    await expect(purchaseOrderService.confirmReception(300001)).resolves.toMatchObject({ stock: { quantity: 5 } });
  });

  it('rejects a purchase order DHL has not delivered yet with a 409 and changes nothing', async () => {
    for (const status of [null, 'Confirmed', 'Ready for pickup', 'In transit', 'Stuck in customs']) {
      mockControlTower({ sku: 'NO-THRESHOLD', quantity: 30, status });

      await expect(purchaseOrderService.confirmReception(300001)).rejects.toMatchObject({ status: 409 });
      expect(receptions()).toHaveLength(0);
    }
    expect(await stockOf('NO-THRESHOLD')).toBe(12);
  });

  it('rejects a purchase order that was already received with a 409 and changes nothing', async () => {
    mockControlTower({ sku: 'NO-THRESHOLD', quantity: 30, status: 'Received' });

    await expect(purchaseOrderService.confirmReception(300001)).rejects.toMatchObject({ status: 409 });
    expect(await stockOf('NO-THRESHOLD')).toBe(12);
    expect(receptions()).toHaveLength(0);
  });

  it('rejects a purchase order the Control Tower does not know with a 404', async () => {
    mockServices(() => json(404, { error: { message: 'Purchase order not found' } }));

    await expect(purchaseOrderService.confirmReception(300001)).rejects.toMatchObject({ status: 404 });
  });

  it('adds nothing to stock when the Control Tower does not accept the reception', async () => {
    mockServices((url) =>
      url === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/300001`
        ? json(200, { data: { id: 300001, sku: 'NO-THRESHOLD', quantity: 30, status: 'Delivered', expectedArrival: null } })
        : json(400, { error: { message: 'Status must be one of: Confirmed, Preparing' } }),
    );

    await expect(purchaseOrderService.confirmReception(300001)).rejects.toMatchObject({ status: 502 });
    expect(await stockOf('NO-THRESHOLD')).toBe(12);
  });
});

describe('a stock task when an order takes a product to or below its re-order threshold', () => {
  it('is asked for when the stock goes from above the threshold to exactly the threshold', async () => {
    // 25 in stock, threshold 10: 15 ordered leaves exactly 10
    await orderService.create(singlePart(300001, 'WITH-THRESHOLD', 15));

    expect(stockTasks().map(({ body }) => body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 10, threshold: 10 }]);
  });

  it('is asked for after the reorder, so the task can name the purchase order', async () => {
    // 25 in stock, 20 ordered: 5 left, below the threshold of 10, so 5 are reordered first
    await orderService.create(singlePart(300002, 'WITH-THRESHOLD', 20));

    expect(stockTasks().map(({ body }) => body)).toEqual([{ sku: 'WITH-THRESHOLD', quantity: 5, threshold: 10 }]);
    expect(calls.indexOf(purchaseOrders()[0])).toBeLessThan(calls.indexOf(stockTasks()[0]));
  });

  it('is not asked for while the stock stays above the threshold', async () => {
    await orderService.create(singlePart(300003, 'WITH-THRESHOLD', 14));

    expect(stockTasks()).toHaveLength(0);
  });

  it('is not asked for again for a change below the threshold', async () => {
    await orderService.create(singlePart(300004, 'WITH-THRESHOLD', 16));
    mockServices();

    // 9 left, 1 more ordered: still below, it didn't cross the threshold this time
    await orderService.create(singlePart(300005, 'WITH-THRESHOLD', 1));
    expect(stockTasks()).toHaveLength(0);
  });

  it('is not asked for when the stock does not cover the order, as nothing is taken', async () => {
    await orderService.create(singlePart(300006, 'WITH-THRESHOLD', 26));

    expect(stockTasks()).toHaveLength(0);
  });

  it('keeps the order when the Control Tower refuses the task', async () => {
    mockServices((url) => (url === `${CONTROL_TOWER_SERVICE_URL}/stock-tasks` ? json(500, {}) : json(201, { data: { id: 1 } })));

    const order = await orderService.create(singlePart(300007, 'WITH-THRESHOLD', 15));

    expect(order.status.label).toBe('Received');
    expect(stockTasks()).toHaveLength(1);
  });
});
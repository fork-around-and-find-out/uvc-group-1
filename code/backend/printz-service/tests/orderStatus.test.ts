import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { toCet } from '../src/lib/cet.js';
import { OrderService } from '../src/services/OrderService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { changeOrderStatusInputSchema, createOrderInputSchema, updateOrderInputSchema } from '../src/validation/schemas.js';
import { CONTROL_TOWER_SERVICE_URL, DHL_SERVICE_URL, WEBSHOP_SERVICE_URL } from './testEnv.js';

// The four statuses of the seed
const RECEIVED = 1;
const IN_PRODUCTION = 2;
const DELAYED = 3;
const READY_FOR_PICKUP = 4;

interface FetchCall {
  url: string;
  body: Record<string, unknown>;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const DELIVERY_ADDRESS = 'Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands';

// The webshop answers with the order, its delivery address and its products; the Control Tower and DHL accept everything
const answerAll = (url: string) =>
  url.startsWith(WEBSHOP_SERVICE_URL)
    ? json(200, { data: { id: 7, deliveryAddress: DELIVERY_ADDRESS, orderParts: [{ quantity: 2 }, { quantity: 1 }] } })
    : json(201, { data: { id: 1 } });

// Fakes the Control Tower, DHL and the webshop; every request PRINTZ makes is recorded in `calls`
let calls: FetchCall[];
const mockServices = (answer: (url: string) => Response | Promise<Response> = answerAll) => {
  calls = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return answer(url);
  });
};

const controlTowerCalls = () => calls.filter((c) => c.url === `${CONTROL_TOWER_SERVICE_URL}/status-changes`);
const dhlCalls = () => calls.filter((c) => c.url === `${DHL_SERVICE_URL}/orders`);

const orderService = new OrderService();
const createOrder = (gfuOrderId: number, statusId = RECEIVED) =>
  prisma.printzOrder.create({ data: { gfuOrderId, sku: '02-L-W-00', statusId } });

beforeEach(async () => {
  await prisma.printzStatusChange.deleteMany();
  await prisma.printzOrder.deleteMany();
  await prisma.printzStatus.deleteMany();

  await prisma.printzStatus.createMany({
    data: [
      { id: RECEIVED, label: 'Received', description: 'Waiting to be produced', delay: 0 },
      { id: IN_PRODUCTION, label: 'In Production', description: 'Being printed', delay: 0 },
      { id: DELAYED, label: 'Delayed', description: 'Delayed', delay: 2 },
      { id: READY_FOR_PICKUP, label: 'Ready for Pickup', description: 'Ready for DHL', delay: 0 },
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

describe('choosing a production status', () => {
  it('changes the order to the chosen status', async () => {
    const order = await createOrder(1);

    const updated = await orderService.changeOrderStatus(order.id, IN_PRODUCTION);

    expect(updated.status.label).toBe('In Production');
  });

  it('rejects a status that is not one of the four', async () => {
    const order = await createOrder(1);

    await expect(orderService.changeOrderStatus(order.id, 99)).rejects.toEqual(new HttpError(404, 'Status not found'));
    expect(calls).toHaveLength(0);
  });

  it('rejects choosing the status the order already has', async () => {
    const order = await createOrder(1, IN_PRODUCTION);

    await expect(orderService.changeOrderStatus(order.id, IN_PRODUCTION)).rejects.toMatchObject({ status: 409 });
    expect(await prisma.printzStatusChange.count()).toBe(0);
  });

  it('accepts exactly one status id', () => {
    expect(changeOrderStatusInputSchema.safeParse({ statusId: IN_PRODUCTION }).success).toBe(true);
    expect(changeOrderStatusInputSchema.safeParse({}).success).toBe(false);
    expect(changeOrderStatusInputSchema.safeParse({ statusId: [1, 2] }).success).toBe(false);
    expect(changeOrderStatusInputSchema.safeParse({ statusId: 'In Production' }).success).toBe(false);
  });
});

describe('DHL delivering the products of an order', () => {
  it('accepts Received for a new order, which already has that status, and tells the Control Tower', async () => {
    const order = await orderService.createOrder({ gfuOrderId: 7, sku: '02-L-W-00' });

    const updated = await orderService.changeOrderStatus(order.id, RECEIVED);

    expect(updated.status.label).toBe('Received');
    // No delayDays: being delivered doesn't delay the order
    expect(controlTowerCalls().map((c) => c.body)).toEqual([
      { orderId: 7, author: 'PRINTZ', lastStatus: 'Received', newStatus: 'Received' },
    ]);
    expect((await orderService.getStatusChanges(order.id)).map((c) => [c.lastStatus, c.newStatus])).toEqual([
      ['Received', 'Received'],
    ]);
  });

  it('accepts it only once', async () => {
    const order = await createOrder(7);
    await orderService.changeOrderStatus(order.id, RECEIVED);

    await expect(orderService.changeOrderStatus(order.id, RECEIVED)).rejects.toMatchObject({ status: 409 });
    expect(controlTowerCalls()).toHaveLength(1);
    expect(await prisma.printzStatusChange.count()).toBe(1);
  });

  it('rejects it for an order that was moved back to Received', async () => {
    const order = await createOrder(7);
    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);
    await orderService.changeOrderStatus(order.id, RECEIVED);

    await expect(orderService.changeOrderStatus(order.id, RECEIVED)).rejects.toMatchObject({ status: 409 });
    expect(await prisma.printzStatusChange.count()).toBe(2);
  });

  it('can go into production afterwards', async () => {
    const order = await createOrder(7);
    await orderService.changeOrderStatus(order.id, RECEIVED);

    expect((await orderService.changeOrderStatus(order.id, IN_PRODUCTION)).status.label).toBe('In Production');
  });
});

describe('the fragile tag from DHL', () => {
  it('starts as not fragile', async () => {
    const order = await orderService.createOrder({ gfuOrderId: 1, sku: '02-L-W-00' });

    expect(order.fragile).toBe(false);
  });

  it('is stored when DHL sets it, without changing the status', async () => {
    const order = await createOrder(1);

    const updated = await orderService.updateOrder(order.id, { fragile: true });

    expect(updated.fragile).toBe(true);
    expect(updated.status.label).toBe('Received');
    expect(await prisma.printzStatusChange.count()).toBe(0);
  });

  it('gives a 404 for an unknown order', async () => {
    await expect(orderService.updateOrder(99999, { fragile: true })).rejects.toEqual(new HttpError(404, 'Order not found'));
  });

  it('accepts only true or false', () => {
    expect(updateOrderInputSchema.safeParse({ fragile: true }).success).toBe(true);
    expect(updateOrderInputSchema.safeParse({}).success).toBe(false);
    expect(updateOrderInputSchema.safeParse({ fragile: 'yes' }).success).toBe(false);
  });
});

describe('storing the status change', () => {
  it('stores every change with the previous and the new status', async () => {
    const order = await createOrder(1);

    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);
    await orderService.changeOrderStatus(order.id, DELAYED);

    const changes = await orderService.getStatusChanges(order.id);
    expect(changes.map((c) => [c.lastStatus, c.newStatus])).toEqual([
      ['Received', 'In Production'],
      ['In Production', 'Delayed'],
    ]);
  });

  it('gives the time of each change in CET', async () => {
    const order = await createOrder(1);
    const before = Date.now();

    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);

    const [change] = await orderService.getStatusChanges(order.id);
    expect(change.changedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/);
    // The same moment, only written in CET (SQLite keeps milliseconds, the CET string does not)
    expect(new Date(change.changedAt).getTime()).toBeGreaterThanOrEqual(Math.floor(before / 1000) * 1000);
    expect(new Date(change.changedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('writes winter times as CET and summer times as CEST', () => {
    expect(toCet(new Date('2026-12-10T14:03:00Z'))).toBe('2026-12-10T15:03:00+01:00');
    expect(toCet(new Date('2026-07-01T10:00:00Z'))).toBe('2026-07-01T12:00:00+02:00');
  });

  it('gives a 404 for the history of an unknown order', async () => {
    await expect(orderService.getStatusChanges(99999)).rejects.toEqual(new HttpError(404, 'Order not found'));
  });
});

describe('sending the status change to the Control Tower', () => {
  it('sends every change with PRINTZ as the author and the GFU order id', async () => {
    const order = await createOrder(7);

    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);

    expect(controlTowerCalls().map((c) => c.body)).toEqual([
      { orderId: 7, author: 'PRINTZ', lastStatus: 'Received', newStatus: 'In Production' },
    ]);
  });

  it('sends the delay of the status along', async () => {
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, DELAYED);

    expect(controlTowerCalls()[0].body).toMatchObject({ newStatus: 'Delayed', delayDays: 2 });
  });

  it('counts the delay once when two products of one GFU order are delayed at the same time', async () => {
    const shirt = await createOrder(7, IN_PRODUCTION);
    const mug = await createOrder(7, IN_PRODUCTION);
    const otherOrder = await createOrder(8, IN_PRODUCTION);

    for (const { id } of [shirt, mug, otherOrder]) await orderService.changeOrderStatus(id, DELAYED);

    expect(controlTowerCalls().map((c) => [c.body.orderId, c.body.delayDays])).toEqual([[7, 2], [7, undefined], [8, 2]]);
  });

  it('still saves the change when the Control Tower rejects it', async () => {
    mockServices(() => json(404, { error: { message: 'Order not found' } }));
    const order = await createOrder(7);

    const updated = await orderService.changeOrderStatus(order.id, IN_PRODUCTION);

    expect(updated.status.label).toBe('In Production');
    expect(await prisma.printzStatusChange.count()).toBe(1);
  });

  it('still saves the change when the Control Tower cannot be reached', async () => {
    mockServices(() => Promise.reject(new TypeError('fetch failed')));
    const order = await createOrder(7);

    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);

    expect(await prisma.printzStatusChange.count()).toBe(1);
  });
});

describe('booking DHL', () => {
  it('books DHL to the customer once the order is ready for pickup', async () => {
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(dhlCalls()).toHaveLength(1);
    expect(dhlCalls()[0].body).toMatchObject({ gfuOrderId: 7, route: 'PRINTZ - customer' });
  });

  it('does not book DHL for the other statuses', async () => {
    const order = await createOrder(7);

    await orderService.changeOrderStatus(order.id, IN_PRODUCTION);
    await orderService.changeOrderStatus(order.id, DELAYED);

    expect(dhlCalls()).toHaveLength(0);
  });

  it('books DHL once, when the last product of the GFU order is ready', async () => {
    const shirt = await createOrder(7, IN_PRODUCTION);
    const mug = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(shirt.id, READY_FOR_PICKUP);
    expect(dhlCalls()).toHaveLength(0);

    await orderService.changeOrderStatus(mug.id, READY_FOR_PICKUP);
    expect(dhlCalls()).toHaveLength(1);
  });

  it('books DHL as not fragile when DHL delivered no product as fragile', async () => {
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(dhlCalls()[0].body).toMatchObject({ fragile: false });
  });

  it('books DHL as fragile when one product of the parcel is fragile', async () => {
    const shirt = await createOrder(7, IN_PRODUCTION);
    const mug = await createOrder(7, IN_PRODUCTION);
    await orderService.updateOrder(mug.id, { fragile: true });

    await orderService.changeOrderStatus(shirt.id, READY_FOR_PICKUP);
    await orderService.changeOrderStatus(mug.id, READY_FOR_PICKUP);

    expect(dhlCalls()[0].body).toMatchObject({ gfuOrderId: 7, fragile: true });
  });

  it('books DHL with the delivery address the webshop has for the GFU order', async () => {
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(calls.some((c) => c.url === `${WEBSHOP_SERVICE_URL}/orders/7`)).toBe(true);
    expect(dhlCalls()[0].body).toMatchObject({ gfuOrderId: 7, deliveryAddress: DELIVERY_ADDRESS });
  });

  it('books a parcel that weighs 250 g per product of the order', async () => {
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(dhlCalls()[0].body).toMatchObject({ weightGrams: 750, heightMillimeters: 400, widthMillimeters: 600, depthMillimeters: 400 });
  });

  it('still books DHL, without an address, when the webshop cannot give one', async () => {
    mockServices((url) => (url.startsWith(WEBSHOP_SERVICE_URL) ? json(404, { error: { message: 'Order not found' } }) : answerAll(url)));
    const order = await createOrder(7, IN_PRODUCTION);

    await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(dhlCalls()).toHaveLength(1);
    expect(dhlCalls()[0].body).not.toHaveProperty('deliveryAddress');
    expect(dhlCalls()[0].body).toMatchObject({ weightGrams: 250 });
  });

  it('still saves the change when DHL cannot be booked', async () => {
    mockServices((url) => (url.startsWith(DHL_SERVICE_URL) ? json(500, {}) : json(201, { data: {} })));
    const order = await createOrder(7, IN_PRODUCTION);

    const updated = await orderService.changeOrderStatus(order.id, READY_FOR_PICKUP);

    expect(updated.status.label).toBe('Ready for Pickup');
  });
});

describe('the production queue (US-014)', () => {
  const B2B = 'B2B';
  const B2C = 'B2C';
  const queueOrder = (gfuOrderId: number, customerType: string, orderedAt: string, statusId = RECEIVED) =>
    prisma.printzOrder.create({ data: { gfuOrderId, sku: '02-L-W-00', customerType, orderedAt: new Date(orderedAt), statusId } });
  const gfuOrderIds = async () => (await orderService.getAllOrders()).map((order) => order.gfuOrderId);

  it('lists B2B orders before B2C orders with the same status, also when the B2C order is older', async () => {
    await queueOrder(1, B2C, '2026-12-10T09:00:00Z');
    await queueOrder(2, B2B, '2026-12-10T10:00:00Z');

    expect(await gfuOrderIds()).toEqual([2, 1]);
  });

  it('lists orders of the same type by order date, oldest first', async () => {
    await queueOrder(1, B2B, '2026-12-12T09:00:00Z');
    await queueOrder(2, B2B, '2026-12-10T09:00:00Z');
    await queueOrder(3, B2C, '2026-12-11T09:00:00Z');
    await queueOrder(4, B2C, '2026-12-09T09:00:00Z');

    expect(await gfuOrderIds()).toEqual([2, 1, 4, 3]);
  });

  it('puts B2B first within each status, not over the statuses', async () => {
    await queueOrder(1, B2C, '2026-12-10T09:00:00Z', RECEIVED);
    await queueOrder(2, B2B, '2026-12-10T09:00:00Z', IN_PRODUCTION);
    await queueOrder(3, B2B, '2026-12-10T09:00:00Z', RECEIVED);

    expect(await gfuOrderIds()).toEqual([3, 1, 2]);
  });

  it('stores the customer type and order date the webshop sends, and counts an order without them as B2C', async () => {
    const b2b = await orderService.createOrder(
      createOrderInputSchema.parse({ gfuOrderId: 1, sku: '02-L-W-00', customerType: B2B, orderedAt: '2026-12-10T09:00:00Z' }),
    );
    const plain = await orderService.createOrder(createOrderInputSchema.parse({ gfuOrderId: 2, sku: '02-L-W-00' }));

    expect(b2b).toMatchObject({ customerType: B2B, orderedAt: new Date('2026-12-10T09:00:00Z') });
    expect(plain.customerType).toBe(B2C);
  });

  it('accepts only B2B or B2C as customer type', () => {
    expect(createOrderInputSchema.safeParse({ gfuOrderId: 1, sku: '02-L-W-00', customerType: 'VIP' }).success).toBe(false);
  });
});

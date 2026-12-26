// Unit tests for the Reorder stock flow: purchase orders, sent to Hong Kong and followed until the warehouse has them.
// Hong Kong is faked: npm test
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { PurchaseOrderService } from '../src/services/PurchaseOrderService.js';
import { CONTACT_ACTION, RESTOCK_ACTION } from '../src/services/TaskService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { createOrder, createOrganizations, json, resetDatabase } from './helpers.js';
import { HONG_KONG_SERVICE_URL } from './testEnv.js';

const purchaseOrderService = new PurchaseOrderService();

interface FetchCall {
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
}

// Fakes Hong Kong; every request is recorded in `calls`. By default it knows its statuses and accepts every order
let calls: FetchCall[];
let statusesAnswer: () => Promise<Response>;
let ordersAnswer: () => Promise<Response>;
const HONG_KONG_STATUSES = [{ id: 3, label: 'Confirmed' }, { id: 4, label: 'Preparing' }, { id: 5, label: 'Ready for pickup' }];

const sentOrders = () => calls.filter((c) => c.url === `${HONG_KONG_SERVICE_URL}/orders`);

beforeEach(async () => {
  await resetDatabase();
  const { Webshop } = await createOrganizations();
  // Expected on 20 December 2026
  await createOrder(Webshop.id, { id: 1 });

  calls = [];
  statusesAnswer = async () => json(200, { data: HONG_KONG_STATUSES });
  ordersAnswer = async () => json(201, { data: { id: 99 } });
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url === `${HONG_KONG_SERVICE_URL}/statuses`) return statusesAnswer();
    if (url === `${HONG_KONG_SERVICE_URL}/orders`) return ordersAnswer();
    throw new Error(`Unexpected request to ${url}`);
  });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('a new purchase order', () => {
  it('is saved and sent to Hong Kong', async () => {
    const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 1 });

    expect(purchaseOrder).toEqual({
      id: expect.any(Number),
      sku: '02-L-W-01',
      quantity: 100,
      orderId: 1,
      requestedDate: expect.any(Date),
      sent: true,
      status: null,
      expectedArrival: null,
    });
    expect(await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrder.id } })).toEqual(purchaseOrder);
  });

  it('is sent with its number, SKU, quantity, requested date and Hong Kong\'s first status', async () => {
    const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `GET ${HONG_KONG_SERVICE_URL}/statuses`,
      `POST ${HONG_KONG_SERVICE_URL}/orders`,
    ]);
    expect(sentOrders()[0].body).toEqual({
      gfuOrderId: purchaseOrder.id,
      sku: '02-L-W-01',
      quantity: 100,
      requestedDate: purchaseOrder.requestedDate.toISOString(),
      statusId: 3,
    });
  });

  it('is marked sent when Hong Kong has it already', async () => {
    ordersAnswer = async () => json(409, { error: { message: 'Order already exists' } });

    expect(await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 })).toMatchObject({ sent: true });
  });

  it.each([400, 404, 500, 503])('stays not sent when Hong Kong answers %i', async (status) => {
    ordersAnswer = async () => json(status, { error: { message: 'No' } });

    const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });

    expect(purchaseOrder).toMatchObject({ sent: false });
    expect(await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrder.id } })).toMatchObject({ sent: false });
    expect(console.warn).toHaveBeenCalledWith(`Purchase order ${purchaseOrder.id} was not accepted by Hong Kong: it answered ${status}`);
  });

  it('stays not sent, and is still saved, when Hong Kong cannot be reached', async () => {
    ordersAnswer = () => Promise.reject(new TypeError('fetch failed'));

    const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });

    expect(purchaseOrder).toMatchObject({ sent: false });
    expect(await prisma.purchaseOrder.count()).toBe(1);
  });

  it('is not sent when Hong Kong cannot say which statuses it has', async () => {
    statusesAnswer = async () => json(500, {});

    expect(await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 })).toMatchObject({ sent: false });
    expect(sentOrders()).toHaveLength(0);
  });

  it('is not sent when Hong Kong has no Confirmed status', async () => {
    statusesAnswer = async () => json(200, { data: [{ id: 4, label: 'Preparing' }, { id: 9, label: 'confirmed' }] });

    expect(await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 })).toMatchObject({ sent: false });
    expect(sentOrders()).toHaveLength(0);
  });

  it('is not sent when Hong Kong answers its statuses with something that is not JSON', async () => {
    statusesAnswer = async () => new Response('<html>Bad gateway</html>', { status: 200 });

    expect(await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 })).toMatchObject({ sent: false });
  });

  describe('for an order without enough stock', () => {
    it('gives staff a task with the SKU, the shortfall and the purchase order', async () => {
      const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 1, shortfall: 60 });

      expect(await prisma.task.findMany()).toEqual([{
        id: expect.any(Number),
        orderId: 1,
        action: RESTOCK_ACTION,
        description: `Not enough stock: 60 × 02-L-W-01 short. PO-${purchaseOrder.id} (100 pieces) is ordered from Hong Kong`,
      }]);
    });

    it('takes the whole quantity as the shortfall when it is not sent', async () => {
      const purchaseOrder = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 1 });

      expect(await prisma.task.findFirst()).toMatchObject({
        description: `Not enough stock: 100 × 02-L-W-01 short. PO-${purchaseOrder.id} (100 pieces) is ordered from Hong Kong`,
      });
    });

    it('does not keep the shortfall on the purchase order', async () => {
      expect(await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 1, shortfall: 60 }))
        .not.toHaveProperty('shortfall');
    });

    it('gives staff the task also when Hong Kong cannot be reached', async () => {
      ordersAnswer = () => Promise.reject(new TypeError('fetch failed'));

      await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 1 });

      expect(await prisma.task.count()).toBe(1);
    });

    it('gives no task for an order the Control Tower does not have, but saves the purchase order', async () => {
      await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100, orderId: 999 });

      expect(await prisma.task.count()).toBe(0);
      expect(await prisma.purchaseOrder.findFirst()).toMatchObject({ orderId: 999, sent: true });
    });
  });

  it('gives no task when it only refills the stock', async () => {
    await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });

    expect(await prisma.task.count()).toBe(0);
    expect(await prisma.purchaseOrder.findFirst()).toMatchObject({ orderId: null });
  });
});

describe('resending a purchase order', () => {
  it('sends one Hong Kong did not get, and marks it sent', async () => {
    ordersAnswer = () => Promise.reject(new TypeError('fetch failed'));
    const { id } = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });
    ordersAnswer = async () => json(201, {});

    expect(await purchaseOrderService.resend(id)).toMatchObject({ id, sent: true });
    expect(sentOrders()).toHaveLength(2);
  });

  it('leaves it not sent when Hong Kong still cannot be reached', async () => {
    ordersAnswer = () => Promise.reject(new TypeError('fetch failed'));
    const { id } = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });

    expect(await purchaseOrderService.resend(id)).toMatchObject({ sent: false });
  });

  it('is a 409 for one that was sent already, and sends nothing', async () => {
    const { id } = await purchaseOrderService.create({ sku: '02-L-W-01', quantity: 100 });
    calls = [];

    await expect(purchaseOrderService.resend(id)).rejects.toEqual(new HttpError(409, 'Purchase order was already sent'));
    expect(calls).toHaveLength(0);
  });

  it('is a 404 for one that does not exist', async () => {
    await expect(purchaseOrderService.resend(999)).rejects.toEqual(new HttpError(404, 'Purchase order not found'));
  });
});

// A purchase order Hong Kong confirmed, expected on 25 December 2026, for order 1
const confirmedPurchaseOrder = (data: { status?: string | null; expectedArrival?: string | null; orderId?: number | null } = {}) =>
  prisma.purchaseOrder.create({
    data: { sku: '02-L-W-01', quantity: 100, orderId: 1, sent: true, status: 'Confirmed', expectedArrival: '2026-12-25T13:00:00+01:00', ...data },
  });

describe('the purchase orders', () => {
  it('are listed oldest first, each with its exceptions oldest first', async () => {
    const first = await confirmedPurchaseOrder();
    const second = await confirmedPurchaseOrder();
    for (const description of ['A', 'B']) {
      await prisma.purchaseOrderException.create({
        data: { purchaseOrderId: second.id, type: 'Incident', description, delayDays: 0, reportedAt: '2026-12-10T13:20:00+01:00' },
      });
    }

    const all = await purchaseOrderService.getAll();

    expect(all.map((po) => po.id)).toEqual([first.id, second.id]);
    expect(all[0].exceptions).toEqual([]);
    expect(all[1].exceptions.map((e) => e.description)).toEqual(['A', 'B']);
  });

  it('are paged', async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await confirmedPurchaseOrder()).id);

    expect((await purchaseOrderService.getAll({ limit: 1, offset: 1 })).map((po) => po.id)).toEqual([ids[1]]);
    expect(await purchaseOrderService.getAll({ offset: 3 })).toEqual([]);
  });

  it('are each found with their status changes and exceptions', async () => {
    const { id } = await confirmedPurchaseOrder();

    expect(await purchaseOrderService.getById(id)).toMatchObject({ id, statusChanges: [], exceptions: [] });
  });

  it('are each a 404 when there is none with that id', async () => {
    await expect(purchaseOrderService.getById(999)).rejects.toEqual(new HttpError(404, 'Purchase order not found'));
  });
});

describe('a status change of a purchase order', () => {
  const status = { author: 'Hong Kong', status: 'Preparing', changedAt: '2026-12-10T12:20:00Z', delayDays: 0 };

  it('is saved in its history, with the time in CET', async () => {
    const { id } = await confirmedPurchaseOrder();

    const purchaseOrder = await purchaseOrderService.changeStatus(id, status);

    expect(purchaseOrder.statusChanges).toEqual([{
      id: expect.any(Number),
      purchaseOrderId: id,
      status: 'Preparing',
      changedAt: '2026-12-10T13:20:00+01:00',
      author: 'Hong Kong',
      delayDays: 0,
    }]);
  });

  it('gives the purchase order its new status and the expected arrival Hong Kong sent', async () => {
    const { id } = await confirmedPurchaseOrder();

    const purchaseOrder = await purchaseOrderService.changeStatus(id, { ...status, expectedArrival: '2026-12-26T13:00:00+01:00' });

    expect(purchaseOrder).toMatchObject({ status: 'Preparing', expectedArrival: '2026-12-26T13:00:00+01:00' });
  });

  it('takes an expected arrival of null as it is', async () => {
    const { id } = await confirmedPurchaseOrder();

    expect(await purchaseOrderService.changeStatus(id, { ...status, expectedArrival: null })).toMatchObject({ expectedArrival: null });
  });

  it('adds its delay to the expected arrival when it comes without one, as DHL sends it', async () => {
    const { id } = await confirmedPurchaseOrder({ status: 'Ready for pickup' });

    const purchaseOrder = await purchaseOrderService.changeStatus(id, { ...status, author: 'DHL', status: 'Stuck in customs', delayDays: 2 });

    expect(purchaseOrder.expectedArrival).toBe('2026-12-27T13:00:00+01:00');
  });

  it('keeps the expected arrival when it comes without one and without delay', async () => {
    const { id } = await confirmedPurchaseOrder({ status: 'Ready for pickup' });

    expect(await purchaseOrderService.changeStatus(id, { ...status, author: 'DHL', status: 'Picked up' }))
      .toMatchObject({ expectedArrival: '2026-12-25T13:00:00+01:00' });
  });

  it('has no expected arrival while the purchase order has none', async () => {
    const { id } = await confirmedPurchaseOrder({ status: 'Ready for pickup', expectedArrival: null });

    expect(await purchaseOrderService.changeStatus(id, { ...status, author: 'DHL', status: 'In transit', delayDays: 3 }))
      .toMatchObject({ expectedArrival: null });
  });

  it('keeps every change in the history, oldest first', async () => {
    const { id } = await confirmedPurchaseOrder({ status: null, expectedArrival: null });

    await purchaseOrderService.changeStatus(id, { ...status, status: 'Confirmed' });
    await purchaseOrderService.changeStatus(id, { ...status, status: 'Preparing' });
    await purchaseOrderService.changeStatus(id, { ...status, status: 'Ready for pickup' });
    await purchaseOrderService.changeStatus(id, { ...status, author: 'DHL', status: 'Picked up' });
    const purchaseOrder = await purchaseOrderService.changeStatus(id, { ...status, author: 'Warehouse', status: 'Received' });

    expect(purchaseOrder.statusChanges.map((c) => `${c.author}: ${c.status}`)).toEqual([
      'Hong Kong: Confirmed', 'Hong Kong: Preparing', 'Hong Kong: Ready for pickup', 'DHL: Picked up', 'Warehouse: Received',
    ]);
    expect(purchaseOrder.status).toBe('Received');
  });

  it('is a 404 for a purchase order that does not exist', async () => {
    await expect(purchaseOrderService.changeStatus(999, status)).rejects.toEqual(new HttpError(404, 'Purchase order not found'));
  });

  it('is a 404 for an author the Control Tower does not know, and saves nothing', async () => {
    const { id } = await confirmedPurchaseOrder();

    await expect(purchaseOrderService.changeStatus(id, { ...status, author: 'FedEx' })).rejects.toEqual(
      new HttpError(404, 'Organization not found'),
    );
    expect(await prisma.purchaseOrderStatusChange.count()).toBe(0);
    expect(await prisma.purchaseOrder.findUnique({ where: { id } })).toMatchObject({ status: 'Confirmed' });
  });

  it.each(['Preparing', 'In transit', 'Received'])('is a 409 once the warehouse received it, also for %p', async (next) => {
    const { id } = await confirmedPurchaseOrder({ status: 'Received' });

    await expect(purchaseOrderService.changeStatus(id, { ...status, status: next })).rejects.toEqual(
      new HttpError(409, 'The warehouse already received this purchase order'),
    );
    expect(await prisma.purchaseOrderStatusChange.count()).toBe(0);
  });

  it.each(['Confirmed', 'Preparing', 'Ready for pickup'])('is a 409 for Hong Kong\'s %p once DHL has it', async (next) => {
    const { id } = await confirmedPurchaseOrder({ status: 'In transit' });

    await expect(purchaseOrderService.changeStatus(id, { ...status, status: next })).rejects.toEqual(
      new HttpError(409, 'This purchase order is not in Hong Kong anymore'),
    );
  });

  it('may be from Hong Kong while Hong Kong has not reported any status yet', async () => {
    const { id } = await confirmedPurchaseOrder({ status: null });

    expect(await purchaseOrderService.changeStatus(id, { ...status, status: 'Confirmed' })).toMatchObject({ status: 'Confirmed' });
  });

  describe('with a delay', () => {
    it('makes the order that waits for it later, with DHL\'s status as the reason', async () => {
      const { id } = await confirmedPurchaseOrder({ status: 'In transit' });

      await purchaseOrderService.changeStatus(id, { ...status, author: 'DHL', status: 'Stuck in customs', delayDays: 2 });

      expect(await prisma.delay.findMany()).toEqual([
        expect.objectContaining({ orderId: 1, purchaseOrderId: id, author: 'DHL', days: 2, reason: 'stuck in customs' }),
      ]);
      expect(await prisma.order.findUnique({ where: { id: 1 } })).toMatchObject({ estimatedDeliveryTime: new Date('2026-12-22T10:00:00Z') });
      expect(await prisma.task.findMany()).toEqual([expect.objectContaining({ action: CONTACT_ACTION })]);
    });

    it('has no reason when Hong Kong reports it, as its statuses only say how far it is', async () => {
      const { id } = await confirmedPurchaseOrder();

      await purchaseOrderService.changeStatus(id, { ...status, delayDays: 1 });

      expect(await prisma.delay.findFirst()).toMatchObject({ author: 'Hong Kong', reason: null, days: 1 });
    });

    it('is only saved on the purchase order when it only refills the stock', async () => {
      const { id } = await confirmedPurchaseOrder({ orderId: null });

      const purchaseOrder = await purchaseOrderService.changeStatus(id, { ...status, delayDays: 1 });

      expect(purchaseOrder.statusChanges).toEqual([expect.objectContaining({ delayDays: 1 })]);
      expect(await prisma.delay.count()).toBe(0);
    });
  });
});

describe('an exception on a purchase order', () => {
  const exception = {
    type: 'Out of stock',
    description: 'No more red mugs',
    delayDays: 3,
    reportedAt: '2026-12-10T13:20:00+01:00',
    expectedArrival: '2026-12-28T13:00:00+01:00',
  };

  it('is saved as Hong Kong sent it, with the new expected arrival', async () => {
    const { id } = await confirmedPurchaseOrder();

    const purchaseOrder = await purchaseOrderService.addException(id, exception);

    expect(purchaseOrder.exceptions).toEqual([{
      id: expect.any(Number),
      purchaseOrderId: id,
      type: 'Out of stock',
      description: 'No more red mugs',
      delayDays: 3,
      reportedAt: '2026-12-10T13:20:00+01:00',
    }]);
    expect(purchaseOrder).toMatchObject({ status: 'Confirmed', expectedArrival: '2026-12-28T13:00:00+01:00' });
  });

  it('can take away the expected arrival', async () => {
    const { id } = await confirmedPurchaseOrder();

    expect(await purchaseOrderService.addException(id, { ...exception, expectedArrival: null })).toMatchObject({ expectedArrival: null });
  });

  it('makes the order that waits for it later, with the exception as the reason', async () => {
    const { id } = await confirmedPurchaseOrder();

    await purchaseOrderService.addException(id, exception);

    expect(await prisma.delay.findMany()).toEqual([
      expect.objectContaining({ orderId: 1, purchaseOrderId: id, author: 'Hong Kong', days: 3, reason: 'Out of stock: No more red mugs' }),
    ]);
  });

  it('makes nothing later without a delay', async () => {
    const { id } = await confirmedPurchaseOrder();

    await purchaseOrderService.addException(id, { ...exception, type: 'Incident', delayDays: 0 });

    expect(await prisma.delay.count()).toBe(0);
    expect(await prisma.task.count()).toBe(0);
  });

  it('may be one of several, listed oldest first', async () => {
    const { id } = await confirmedPurchaseOrder();

    await purchaseOrderService.addException(id, { ...exception, description: 'First', delayDays: 0 });
    const purchaseOrder = await purchaseOrderService.addException(id, { ...exception, description: 'Second', delayDays: 0 });

    expect(purchaseOrder.exceptions.map((e) => e.description)).toEqual(['First', 'Second']);
  });

  it('may be reported before Hong Kong reported a status', async () => {
    const { id } = await confirmedPurchaseOrder({ status: null });

    expect((await purchaseOrderService.addException(id, exception)).exceptions).toHaveLength(1);
  });

  it.each(['Picked up', 'In transit', 'Delivered', 'Received'])('is a 409 once the purchase order is %p', async (current) => {
    const { id } = await confirmedPurchaseOrder({ status: current });

    await expect(purchaseOrderService.addException(id, exception)).rejects.toEqual(
      new HttpError(409, 'This purchase order is not in Hong Kong anymore'),
    );
    expect(await prisma.purchaseOrderException.count()).toBe(0);
  });

  it('is a 404 for a purchase order that does not exist', async () => {
    await expect(purchaseOrderService.addException(999, exception)).rejects.toEqual(new HttpError(404, 'Purchase order not found'));
  });
});

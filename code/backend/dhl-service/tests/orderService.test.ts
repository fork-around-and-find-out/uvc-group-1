// Unit tests for DHL's orders and statuses: the status changes, the pickup date and delays, and what DHL tells the
// Control Tower and PRINTZ. The other services are faked: npm test
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { OrderService } from '../src/services/OrderService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { CONTROL_TOWER_SERVICE_URL, PRINTZ_SERVICE_URL } from './testEnv.js';

const orderService = new OrderService();

// The statuses of the seed; the lowest id is the one every new order starts at
const STATUSES = [
  { id: 1, label: 'pickup planned', description: 'Order is booked, DHL will pick it up', delayDays: 0 },
  { id: 2, label: 'picked up', description: 'Order received, waiting to be processed', delayDays: 0 },
  { id: 3, label: 'processing', description: 'Order is being processed', delayDays: 0 },
  { id: 4, label: 'in transit', description: 'Order has left the warehouse', delayDays: 0 },
  { id: 5, label: 'staff shortage', description: 'Order will be shipped when staff is available', delayDays: 2 },
  { id: 6, label: 'road accident', description: 'Order will be shipped when another vehicle is available', delayDays: 1 },
  { id: 7, label: 'stuck in customs', description: 'Order will be delivered when cleared from customs', delayDays: 1 },
  { id: 8, label: 'delivered', description: 'Order delivered to the customer', delayDays: 0 },
];
const [PICKUP_PLANNED, PICKED_UP, PROCESSING, IN_TRANSIT, STAFF_SHORTAGE, ROAD_ACCIDENT, STUCK_IN_CUSTOMS, DELIVERED] = STATUSES.map((s) => s.id);

const HONG_KONG = 'Hong Kong - warehouse';
const TO_PRINTZ = 'warehouse - PRINTZ';
const TO_CUSTOMER = 'PRINTZ - customer';

const newOrder = (route = TO_PRINTZ, extra: Record<string, unknown> = {}) => ({
  gfuOrderId: 3,
  route,
  weightGrams: 250,
  heightMillimeters: 400,
  widthMillimeters: 600,
  depthMillimeters: 400,
  ...extra,
});

interface FetchCall {
  method: string;
  url: string;
  headers: unknown;
  body: Record<string, unknown> | undefined;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Fakes the Control Tower and PRINTZ; every request is recorded in `calls`. A test can answer a request itself
// through `answer`; without one, every service accepts everything and PRINTZ has orders 11 and 12 with a Received status
let calls: FetchCall[];
let answer: (method: string, url: string) => Response | Promise<Response> | undefined;
const defaultAnswer = (method: string, url: string) => {
  if (method === 'GET' && url.startsWith(`${PRINTZ_SERVICE_URL}/orders?`)) return json(200, { data: [{ id: 11 }, { id: 12 }] });
  if (method === 'GET' && url === `${PRINTZ_SERVICE_URL}/statuses`) {
    return json(200, { data: [{ id: 1, label: 'Pending' }, { id: 6, label: 'Received' }] });
  }
  return json(201, { data: {} });
};

const callsTo = (prefix: string) => calls.filter((c) => c.url.startsWith(prefix));
const controlTowerCalls = () => callsTo(CONTROL_TOWER_SERVICE_URL);
const printzCalls = () => callsTo(PRINTZ_SERVICE_URL).map((c) => `${c.method} ${c.url.slice(PRINTZ_SERVICE_URL.length)}`);
const lastControlTowerCall = () => controlTowerCalls().at(-1);

let errorLog: jest.SpiedFunction<typeof console.error>;

beforeEach(async () => {
  await prisma.order.deleteMany();
  await prisma.status.deleteMany();
  await prisma.status.createMany({ data: STATUSES });

  calls = [];
  answer = () => undefined;
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, headers: init?.headers, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return (await answer(method, url)) ?? defaultAnswer(method, url);
  });
  errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Saves an order straight in the database, so no status change is sent for it
const saveOrder = (data: Record<string, unknown> = {}) =>
  prisma.order.create({ data: { ...newOrder(), statusId: PICKUP_PLANNED, ...data } as Parameters<typeof prisma.order.create>[0]['data'] });

// Moves an order through these statuses, one after the other
const moveThrough = async (id: number, ...statusIds: number[]) => {
  let order;
  for (const statusId of statusIds) order = await orderService.changeOrderStatus(id, statusId);
  return order!;
};

describe('the statuses', () => {
  it('are listed by id', async () => {
    expect(await orderService.getAllStatuses()).toEqual(STATUSES);
  });

  it('are an empty list when there are none', async () => {
    await prisma.status.deleteMany();

    expect(await orderService.getAllStatuses()).toEqual([]);
  });

  it('are each found by id', async () => {
    expect(await orderService.getStatusById(STUCK_IN_CUSTOMS)).toEqual(STATUSES[6]);
  });

  it('are each a 404 when there is none with that id', async () => {
    await expect(orderService.getStatusById(999)).rejects.toEqual(new HttpError(404, 'Status not found'));
  });
});

describe('the list of orders', () => {
  it('is empty without orders', async () => {
    expect(await orderService.getAllOrders()).toEqual([]);
  });

  it('has every order, oldest first, with its full status and expected delivery date', async () => {
    const first = await saveOrder({ gfuOrderId: 1 });
    const second = await saveOrder({ gfuOrderId: 2, route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate: new Date('2026-12-20T10:00:00Z') });

    const orders = await orderService.getAllOrders();

    expect(orders.map((o) => o.id)).toEqual([first.id, second.id]);
    expect(orders[0]).toMatchObject({ orderStatus: STATUSES[0], expectedDeliveryDate: null });
    expect(orders[1]).toMatchObject({ orderStatus: STATUSES[3], expectedDeliveryDate: new Date('2026-12-22T10:00:00Z') });
  });

  it('is paged with a limit and an offset', async () => {
    const ids = [];
    for (let gfuOrderId = 1; gfuOrderId <= 5; gfuOrderId++) ids.push((await saveOrder({ gfuOrderId })).id);

    expect((await orderService.getAllOrders({ limit: 2, offset: 0 })).map((o) => o.id)).toEqual(ids.slice(0, 2));
    expect((await orderService.getAllOrders({ limit: 2, offset: 3 })).map((o) => o.id)).toEqual(ids.slice(3));
    expect((await orderService.getAllOrders({ offset: 1 })).map((o) => o.id)).toEqual(ids.slice(1));
    expect(await orderService.getAllOrders({ limit: 10, offset: 5 })).toEqual([]);
  });

  describe('filtered', () => {
    beforeEach(async () => {
      await saveOrder({ gfuOrderId: 3, route: TO_PRINTZ });
      await saveOrder({ gfuOrderId: 3, route: TO_CUSTOMER });
      await saveOrder({ gfuOrderId: 4, route: TO_PRINTZ });
      await saveOrder({ gfuOrderId: 100003, route: HONG_KONG });
    });

    const listed = async (filter: { route?: string; gfuOrderId?: number }, pagination: { limit?: number; offset: number } = { offset: 0 }) =>
      (await orderService.getAllOrders(pagination, filter)).map((o) => `${o.gfuOrderId} ${o.route}`);

    it('has the orders on one route', async () => {
      expect(await listed({ route: TO_PRINTZ })).toEqual([`3 ${TO_PRINTZ}`, `4 ${TO_PRINTZ}`]);
    });

    it('has the orders of one GFU order, one per route leg', async () => {
      expect(await listed({ gfuOrderId: 3 })).toEqual([`3 ${TO_PRINTZ}`, `3 ${TO_CUSTOMER}`]);
    });

    it('can filter on both', async () => {
      expect(await listed({ route: TO_CUSTOMER, gfuOrderId: 3 })).toEqual([`3 ${TO_CUSTOMER}`]);
    });

    it('is paged after it is filtered', async () => {
      expect(await listed({ route: TO_PRINTZ }, { limit: 1, offset: 1 })).toEqual([`4 ${TO_PRINTZ}`]);
    });

    it.each([
      [{ route: 'warehouse - printz' }],
      [{ route: 'warehouse' }],
      [{ gfuOrderId: 999 }],
      [{ route: HONG_KONG, gfuOrderId: 3 }],
    ])('is empty when no order matches %p exactly', async (filter) => {
      expect(await listed(filter)).toEqual([]);
    });
  });
});

describe('one order', () => {
  it('is found by its id, with its full status and expected delivery date', async () => {
    const { id } = await saveOrder({ route: HONG_KONG, statusId: IN_TRANSIT, pickupDate: new Date('2026-12-01T10:00:00Z'), delayDays: 2 });

    expect(await orderService.getOrderById(id)).toMatchObject({
      id,
      route: HONG_KONG,
      orderStatus: STATUSES[3],
      expectedDeliveryDate: new Date('2026-12-17T10:00:00Z'),
    });
  });

  it('is a 404 when there is none with that id', async () => {
    await expect(orderService.getOrderById(999)).rejects.toEqual(new HttpError(404, 'Order not found'));
  });
});

describe('a new order', () => {
  it('is saved at the initial status, not fragile, not picked up and without delay or address', async () => {
    const order = await orderService.createOrder(newOrder());

    expect(order).toEqual({
      id: expect.any(Number),
      ...newOrder(),
      statusId: PICKUP_PLANNED,
      orderStatus: STATUSES[0],
      pickupDate: null,
      delayDays: 0,
      fragile: false,
      deliveryAddress: null,
      expectedDeliveryDate: null,
    });
    expect(await orderService.getOrderById(order.id)).toEqual(order);
  });

  it('starts at the status with the lowest id, whatever its label', async () => {
    await prisma.status.delete({ where: { id: PICKUP_PLANNED } });

    expect(await orderService.createOrder(newOrder())).toMatchObject({ statusId: PICKED_UP, orderStatus: { label: 'picked up' } });
  });

  it('keeps it fragile and its delivery address', async () => {
    const order = await orderService.createOrder(newOrder(TO_CUSTOMER, { fragile: true, deliveryAddress: 'Edisonweg 4, Vlissingen' }));

    expect(order).toMatchObject({ fragile: true, deliveryAddress: 'Edisonweg 4, Vlissingen' });
  });

  it('gets its expected delivery date when it was picked up already', async () => {
    const order = await orderService.createOrder(newOrder(TO_CUSTOMER, { pickupDate: new Date('2026-12-20T10:00:00Z') }));

    expect(order.expectedDeliveryDate).toEqual(new Date('2026-12-22T10:00:00Z'));
  });

  it('may be one of several for the same GFU order', async () => {
    await orderService.createOrder(newOrder(TO_PRINTZ));
    await orderService.createOrder(newOrder(TO_CUSTOMER));

    expect(await prisma.order.count({ where: { gfuOrderId: 3 } })).toBe(2);
  });

  it('may be on a route DHL has no transit time for, and then has no expected delivery date', async () => {
    const order = await orderService.createOrder(newOrder('Vlissingen - Middelburg', { pickupDate: new Date('2026-12-20T10:00:00Z') }));

    expect(order.expectedDeliveryDate).toBeNull();
  });

  it('is a 409 when there are no statuses yet, and is not saved or sent', async () => {
    await prisma.status.deleteMany();

    await expect(orderService.createOrder(newOrder())).rejects.toEqual(
      new HttpError(409, 'No statuses exist yet, so the order cannot be created'),
    );
    expect(await prisma.order.count()).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('is sent to the Control Tower as its first status change', async () => {
    await orderService.createOrder(newOrder());

    expect(controlTowerCalls()).toEqual([{
      method: 'POST',
      url: `${CONTROL_TOWER_SERVICE_URL}/status-changes`,
      headers: { 'Content-Type': 'application/json' },
      body: { orderId: 3, author: 'DHL', lastStatus: 'NONE', newStatus: 'pickup planned' },
    }]);
  });

  it('is sent with the delay of its initial status, when it has one', async () => {
    await prisma.status.update({ where: { id: PICKUP_PLANNED }, data: { delayDays: 2 } });

    await orderService.createOrder(newOrder());

    expect(lastControlTowerCall()?.body).toMatchObject({ delayDays: 2 });
  });

  it('from Hong Kong is sent to its purchase order in the Control Tower instead', async () => {
    const before = Date.now();

    await orderService.createOrder(newOrder(HONG_KONG, { gfuOrderId: 100003 }));

    expect(controlTowerCalls()).toEqual([expect.objectContaining({
      method: 'POST',
      url: `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/100003/status`,
      body: { author: 'DHL', status: 'Pickup planned', delayDays: 0, changedAt: expect.any(String) },
    })]);
    const changedAt = Date.parse(String(lastControlTowerCall()?.body?.changedAt));
    expect(changedAt).toBeGreaterThanOrEqual(before);
    expect(changedAt).toBeLessThanOrEqual(Date.now());
  });

  it.each([
    ['cannot be reached', () => Promise.reject(new TypeError('fetch failed'))],
    ['answers 404', () => json(404, { error: { message: 'Order not found' } })],
    ['answers 500', () => json(500, {})],
    ['answers something that is not JSON', () => new Response('Bad gateway', { status: 502 })],
  ])('is still saved when the Control Tower %s', async (_kind, controlTowerAnswer) => {
    answer = (_method, url) => (url.startsWith(CONTROL_TOWER_SERVICE_URL) ? controlTowerAnswer() : undefined);

    const order = await orderService.createOrder(newOrder());

    expect(await orderService.getOrderById(order.id)).toMatchObject({ statusId: PICKUP_PLANNED });
    expect(errorLog).toHaveBeenCalledWith('Status change of order 3 was saved, but not sent to the Control Tower:', expect.any(Error));
  });

  it('says what the Control Tower answered when it refuses the status change', async () => {
    answer = () => json(404, { error: { message: 'Order not found' } });

    await orderService.createOrder(newOrder());

    expect(String(errorLog.mock.calls[0][1])).toBe(
      `Error: POST ${CONTROL_TOWER_SERVICE_URL}/status-changes failed (404): Order not found`,
    );
  });

  it('logs the purchase order when the Control Tower cannot get its status', async () => {
    answer = () => Promise.reject(new TypeError('fetch failed'));

    await orderService.createOrder(newOrder(HONG_KONG, { gfuOrderId: 100003 }));

    expect(errorLog).toHaveBeenCalledWith(
      'Status change of purchase order 100003 was saved, but not sent to the Control Tower:',
      expect.any(TypeError),
    );
  });
});

describe('a status change of an order', () => {
  it('gives the order its new status', async () => {
    const { id } = await saveOrder();

    const order = await orderService.changeOrderStatus(id, PICKED_UP);

    expect(order).toMatchObject({ id, statusId: PICKED_UP, orderStatus: STATUSES[1] });
    expect(await orderService.getOrderById(id)).toEqual(order);
  });

  it('is sent to the Control Tower with the status before it', async () => {
    const { id } = await saveOrder();

    await orderService.changeOrderStatus(id, PICKED_UP);

    expect(controlTowerCalls()).toEqual([expect.objectContaining({
      method: 'POST',
      url: `${CONTROL_TOWER_SERVICE_URL}/status-changes`,
      body: { orderId: 3, author: 'DHL', lastStatus: 'pickup planned', newStatus: 'picked up' },
    })]);
  });

  it('may skip statuses and go back to an earlier one', async () => {
    const { id } = await saveOrder();

    await moveThrough(id, DELIVERED, PICKUP_PLANNED);

    expect(await orderService.getOrderById(id)).toMatchObject({ statusId: PICKUP_PLANNED });
  });

  it('is a 404 for an order that does not exist', async () => {
    await expect(orderService.changeOrderStatus(999, PICKED_UP)).rejects.toEqual(new HttpError(404, 'Order not found'));
    expect(calls).toHaveLength(0);
  });

  it('is a 404 for a status that does not exist, and changes nothing', async () => {
    const { id } = await saveOrder();

    await expect(orderService.changeOrderStatus(id, 999)).rejects.toEqual(new HttpError(404, 'Status not found'));
    expect(await orderService.getOrderById(id)).toMatchObject({ statusId: PICKUP_PLANNED });
    expect(calls).toHaveLength(0);
  });

  it('is a 409 for the status the order has already, so its delay is not added twice', async () => {
    const { id } = await saveOrder({ statusId: STAFF_SHORTAGE, delayDays: 2 });

    await expect(orderService.changeOrderStatus(id, STAFF_SHORTAGE)).rejects.toEqual(
      new HttpError(409, "The order is already 'staff shortage'"),
    );
    expect(await orderService.getOrderById(id)).toMatchObject({ delayDays: 2 });
    expect(calls).toHaveLength(0);
  });

  describe('to stuck in customs', () => {
    it('is fine for an order from Hong Kong, the only route that crosses a border', async () => {
      const { id } = await saveOrder({ route: HONG_KONG, statusId: IN_TRANSIT, pickupDate: new Date() });

      expect(await orderService.changeOrderStatus(id, STUCK_IN_CUSTOMS)).toMatchObject({ statusId: STUCK_IN_CUSTOMS, delayDays: 1 });
    });

    it.each([TO_PRINTZ, TO_CUSTOMER])('is a 409 for an order on %p, and changes nothing', async (route) => {
      const { id } = await saveOrder({ route, statusId: IN_TRANSIT });

      await expect(orderService.changeOrderStatus(id, STUCK_IN_CUSTOMS)).rejects.toEqual(
        new HttpError(409, `Only orders from Hong Kong go through customs; this one is on '${route}'`),
      );
      expect(await orderService.getOrderById(id)).toMatchObject({ statusId: IN_TRANSIT, delayDays: 0 });
      expect(calls).toHaveLength(0);
    });
  });

  describe('to in transit for the first time', () => {
    it('sets the pickup date to now, so the order gets its expected delivery date', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER });
      const before = Date.now();

      const order = await orderService.changeOrderStatus(id, IN_TRANSIT);

      expect(order.pickupDate!.getTime()).toBeGreaterThanOrEqual(before);
      expect(order.pickupDate!.getTime()).toBeLessThanOrEqual(Date.now());
      expect(order.expectedDeliveryDate).toEqual(new Date(order.pickupDate!.getTime() + 2 * 24 * 60 * 60 * 1000));
    });

    it('forgets the delays before the pickup: they are in the pickup date already', async () => {
      const { id } = await saveOrder();
      expect(await moveThrough(id, STAFF_SHORTAGE, ROAD_ACCIDENT)).toMatchObject({ delayDays: 3, pickupDate: null });

      expect(await orderService.changeOrderStatus(id, IN_TRANSIT)).toMatchObject({ delayDays: 0 });
    });

    it('keeps a pickup date the order came with', async () => {
      const pickupDate = new Date('2026-12-20T10:00:00Z');
      const { id } = await saveOrder({ route: TO_CUSTOMER, pickupDate });

      expect(await orderService.changeOrderStatus(id, IN_TRANSIT)).toMatchObject({ pickupDate });
    });
  });

  describe('after the pickup', () => {
    const pickupDate = new Date('2026-12-20T10:00:00Z');

    it('adds the delay of each status to the expected delivery date', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate });

      const order = await moveThrough(id, STAFF_SHORTAGE, ROAD_ACCIDENT);

      expect(order).toMatchObject({ delayDays: 3, expectedDeliveryDate: new Date('2026-12-25T10:00:00Z') });
    });

    it('keeps the delays when the order moves on, also when it is in transit again', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate });

      const order = await moveThrough(id, STAFF_SHORTAGE, IN_TRANSIT, DELIVERED);

      expect(order).toMatchObject({ delayDays: 2, pickupDate, expectedDeliveryDate: new Date('2026-12-24T10:00:00Z') });
    });

    it('adds the same delay again when the order gets that status a second time', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate });

      expect(await moveThrough(id, STAFF_SHORTAGE, IN_TRANSIT, STAFF_SHORTAGE)).toMatchObject({ delayDays: 4 });
    });

    it('sends the delay of the status to the Control Tower, only when it has one', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate });

      await moveThrough(id, STAFF_SHORTAGE, IN_TRANSIT);

      expect(controlTowerCalls().map((c) => c.body)).toEqual([
        { orderId: 3, author: 'DHL', lastStatus: 'in transit', newStatus: 'staff shortage', delayDays: 2 },
        { orderId: 3, author: 'DHL', lastStatus: 'staff shortage', newStatus: 'in transit' },
      ]);
    });
  });

  describe('of an order from Hong Kong', () => {
    it.each([
      [PICKED_UP, 'Picked up', 0],
      [IN_TRANSIT, 'In transit', 0],
      [STAFF_SHORTAGE, 'Staff shortage', 2],
      [STUCK_IN_CUSTOMS, 'Stuck in customs', 1],
      [DELIVERED, 'Delivered', 0],
    ])('goes to its purchase order as %p', async (statusId, status, delayDays) => {
      const { id } = await saveOrder({ route: HONG_KONG, gfuOrderId: 100003, statusId: PROCESSING });

      await orderService.changeOrderStatus(id, statusId);

      expect(controlTowerCalls()).toEqual([expect.objectContaining({
        url: `${CONTROL_TOWER_SERVICE_URL}/purchase-orders/100003/status`,
        body: { author: 'DHL', status, delayDays, changedAt: expect.any(String) },
      })]);
      expect(new Date(String(lastControlTowerCall()?.body?.changedAt)).toISOString()).toBe(lastControlTowerCall()?.body?.changedAt);
    });

    it('is not handed over to anyone when it is delivered: the warehouse staff receive it themselves', async () => {
      const { id } = await saveOrder({ route: HONG_KONG, gfuOrderId: 100003, statusId: IN_TRANSIT });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(calls.map((c) => c.url)).toEqual([`${CONTROL_TOWER_SERVICE_URL}/purchase-orders/100003/status`]);
    });
  });

  describe('to delivered', () => {
    it('tells the Control Tower that the customer has an order delivered on the last route', async () => {
      const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(lastControlTowerCall()?.body).toEqual({ orderId: 3, author: 'DHL', lastStatus: 'in transit', newStatus: 'delivered', withCustomer: true });
      expect(printzCalls()).toEqual([]);
    });

    it('does not say the customer has it when it is delivered at PRINTZ', async () => {
      const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(lastControlTowerCall()?.body).not.toHaveProperty('withCustomer');
    });

    it('hands an order on its way to PRINTZ over: PRINTZ gets the fragile tag and sets its orders to Received', async () => {
      const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT, fragile: true });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(printzCalls()).toEqual([
        'GET /orders?gfuOrderId=3',
        'PATCH /orders/11',
        'PATCH /orders/12',
        'GET /statuses',
        'POST /orders/11/status',
        'POST /orders/12/status',
      ]);
      const printz = callsTo(PRINTZ_SERVICE_URL);
      expect(printz[0]).toMatchObject({ headers: undefined, body: undefined });
      expect(printz[1].body).toEqual({ fragile: true });
      expect(printz[4].body).toEqual({ statusId: 6 });
      expect(printz[5].body).toEqual({ statusId: 6 });
    });

    it('tells PRINTZ that an order is not fragile too', async () => {
      const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT, fragile: false });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(callsTo(`${PRINTZ_SERVICE_URL}/orders/11`)[0].body).toEqual({ fragile: false });
    });

    it('sends the Control Tower the change before it hands the order over', async () => {
      const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT });

      await orderService.changeOrderStatus(id, DELIVERED);

      expect(calls[0].url).toBe(`${CONTROL_TOWER_SERVICE_URL}/status-changes`);
    });

    it.each([PICKED_UP, IN_TRANSIT, STAFF_SHORTAGE])('hands nothing over for status %p', async (statusId) => {
      const { id } = await saveOrder({ route: TO_PRINTZ, statusId: PICKUP_PLANNED });

      await orderService.changeOrderStatus(id, statusId);

      expect(printzCalls()).toEqual([]);
    });

    describe('when PRINTZ cannot take it over', () => {
      const deliver = async () => {
        const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT });
        const order = await orderService.changeOrderStatus(id, DELIVERED);
        expect(order).toMatchObject({ statusId: DELIVERED });
        expect(await orderService.getOrderById(id)).toMatchObject({ statusId: DELIVERED });
        expect(errorLog).toHaveBeenCalledWith(`Order 3 was delivered on '${TO_PRINTZ}', but not handed over:`, expect.any(Error));
        return String(errorLog.mock.calls.at(-1)?.[1]);
      };

      it('is still delivered when PRINTZ has no order for it', async () => {
        answer = (method, url) => (method === 'GET' && url.includes('/orders?') ? json(200, { data: [] }) : undefined);

        expect(await deliver()).toBe('Error: PRINTZ has no order for GFU order 3');
        expect(printzCalls()).toEqual(['GET /orders?gfuOrderId=3']);
      });

      it('is still delivered when PRINTZ has no Received status, and no status is set', async () => {
        answer = (_method, url) => (url.endsWith('/statuses') ? json(200, { data: [{ id: 6, label: 'received' }] }) : undefined);

        expect(await deliver()).toBe(`Error: ${PRINTZ_SERVICE_URL} has no 'Received' status`);
        expect(printzCalls()).not.toContain('POST /orders/11/status');
      });

      it('is still delivered when PRINTZ cannot be reached', async () => {
        answer = (_method, url) => (url.startsWith(PRINTZ_SERVICE_URL) ? Promise.reject(new TypeError('fetch failed')) : undefined);

        await deliver();
        expect(printzCalls()).toEqual(['GET /orders?gfuOrderId=3']);
      });

      it('stops at the first order PRINTZ refuses', async () => {
        answer = (method, url) => (method === 'PATCH' && url.endsWith('/orders/11') ? json(404, { error: { message: 'Order not found' } }) : undefined);

        expect(await deliver()).toBe(`Error: PATCH ${PRINTZ_SERVICE_URL}/orders/11 failed (404): Order not found`);
        expect(printzCalls()).toEqual(['GET /orders?gfuOrderId=3', 'PATCH /orders/11']);
      });

      it('says there was no message when PRINTZ fails without one', async () => {
        answer = (method, url) => (method === 'POST' && url.endsWith('/orders/12/status') ? new Response('', { status: 500 }) : undefined);

        expect(await deliver()).toBe(`Error: POST ${PRINTZ_SERVICE_URL}/orders/12/status failed (500): no message`);
      });
    });
  });

  it('is still saved when the Control Tower cannot be reached', async () => {
    answer = (_method, url) => (url.startsWith(CONTROL_TOWER_SERVICE_URL) ? Promise.reject(new TypeError('fetch failed')) : undefined);
    const { id } = await saveOrder({ route: TO_CUSTOMER, statusId: IN_TRANSIT, pickupDate: new Date() });

    expect(await orderService.changeOrderStatus(id, STAFF_SHORTAGE)).toMatchObject({ statusId: STAFF_SHORTAGE, delayDays: 2 });
    expect(errorLog).toHaveBeenCalledWith('Status change of order 3 was saved, but not sent to the Control Tower:', expect.any(TypeError));
  });

  it('hands the order over even when the Control Tower cannot be reached', async () => {
    answer = (_method, url) => (url.startsWith(CONTROL_TOWER_SERVICE_URL) ? Promise.reject(new TypeError('fetch failed')) : undefined);
    const { id } = await saveOrder({ route: TO_PRINTZ, statusId: IN_TRANSIT });

    await orderService.changeOrderStatus(id, DELIVERED);

    expect(printzCalls()).toContain('POST /orders/11/status');
  });
});


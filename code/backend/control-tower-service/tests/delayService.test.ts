// Unit tests for the delays of orders, which move their expected delivery and give staff a task: npm test
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { DelayService } from '../src/services/DelayService.js';
import { CONTACT_ACTION, PICKING_STATUS } from '../src/services/TaskService.js';
import { createOrder, createOrganizations, resetDatabase, type OrganizationName } from './helpers.js';

const delayService = new DelayService();
let organizations: Record<OrganizationName, { id: number; name: string }>;

beforeEach(async () => {
  await resetDatabase();
  organizations = await createOrganizations();
  // Expected on 20 December 2026
  await createOrder(organizations.Webshop.id, { id: 1 });
});

afterAll(async () => {
  await prisma.$disconnect();
});

const expectedDelivery = async (orderId = 1) =>
  (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).estimatedDeliveryTime;
const taskDescriptions = async () => (await prisma.task.findMany({ orderBy: { id: 'asc' } })).map((t) => t.description);

describe('a delay of an order', () => {
  it('moves its expected delivery by the days of the delay', async () => {
    await delayService.add(1, { author: 'DHL', days: 3, reason: 'stuck in customs' });

    expect(await expectedDelivery()).toEqual(new Date('2026-12-23T10:00:00Z'));
  });

  it('is saved with who reported it, how many days and why', async () => {
    await delayService.add(1, { author: 'DHL', days: 1, reason: 'stuck in customs' });

    expect(await delayService.getAll()).toEqual([{
      id: expect.any(Number),
      orderId: 1,
      purchaseOrderId: null,
      author: 'DHL',
      days: 1,
      reason: 'stuck in customs',
      reportedAt: expect.any(Date),
    }]);
  });

  it('gives staff a task to contact the customer about it', async () => {
    await delayService.add(1, { author: 'DHL', days: 1, reason: 'stuck in customs' });

    expect(await prisma.task.findMany()).toEqual([{
      id: expect.any(Number),
      orderId: 1,
      action: CONTACT_ACTION,
      description: 'Shipping delay at DHL on order #1 (stuck in customs): 1 day later, now expected on 21 December 2026',
    }]);
  });

  it.each([
    ['DHL', 'Shipping delay at DHL'],
    ['PRINTZ', 'Production delay at PRINTZ'],
    ['Hong Kong', 'Supplier delay at Hong Kong'],
    ['Warehouse', 'Warehouse delay'],
    ['Webshop', 'Webshop delay'],
    ['FedEx', 'Delay at FedEx'],
  ])('is named after the kind of delay %p reports', async (author, start) => {
    await delayService.add(1, { author, days: 2, reason: null });

    expect(await taskDescriptions()).toEqual([`${start} on order #1: 2 days later, now expected on 22 December 2026`]);
  });

  it('says how many days later in the task, one or more', async () => {
    await delayService.add(1, { author: 'Warehouse', days: 1, reason: null });
    await delayService.add(1, { author: 'Warehouse', days: 10, reason: null });

    expect(await taskDescriptions()).toEqual([
      'Warehouse delay on order #1: 1 day later, now expected on 21 December 2026',
      'Warehouse delay on order #1: 10 days later, now expected on 31 December 2026',
    ]);
  });

  it('adds up with the delays before it', async () => {
    await delayService.add(1, { author: 'DHL', days: 2, reason: null });
    await delayService.add(1, { author: 'PRINTZ', days: 3, reason: null });

    expect(await expectedDelivery()).toEqual(new Date('2026-12-25T10:00:00Z'));
    expect(await prisma.delay.count()).toBe(2);
    expect(await prisma.task.count()).toBe(2);
  });

  it('can move the expected delivery into the next year', async () => {
    await delayService.add(1, { author: 'DHL', days: 365, reason: null });

    expect(await expectedDelivery()).toEqual(new Date('2027-12-20T10:00:00Z'));
    expect(await taskDescriptions()).toEqual([expect.stringMatching(/now expected on 20 December 2027$/)]);
  });

  it('only moves its own order', async () => {
    await createOrder(organizations.Webshop.id, { id: 2 });

    await delayService.add(1, { author: 'DHL', days: 2, reason: null });

    expect(await expectedDelivery(2)).toEqual(new Date('2026-12-20T10:00:00Z'));
  });

  it('cannot be added to an order that does not exist, and saves nothing', async () => {
    await expect(delayService.add(999, { author: 'DHL', days: 1, reason: null })).rejects.toThrow();

    expect(await prisma.delay.count()).toBe(0);
    expect(await prisma.task.count()).toBe(0);
  });
});

describe('the list of delays', () => {
  it('is empty without delays', async () => {
    expect(await delayService.getAll()).toEqual([]);
  });

  it('has every delay, oldest first, and is paged', async () => {
    for (const days of [1, 2, 3]) await delayService.add(1, { author: 'DHL', days, reason: null });

    expect((await delayService.getAll()).map((d) => d.days)).toEqual([1, 2, 3]);
    expect((await delayService.getAll({ limit: 1, offset: 1 })).map((d) => d.days)).toEqual([2]);
    expect(await delayService.getAll({ offset: 3 })).toEqual([]);
  });
});

describe('a delay of a purchase order an order waits for', () => {
  const createPurchaseOrder = (orderId: number | null = 1) =>
    prisma.purchaseOrder.create({ data: { sku: '02-L-W-01', quantity: 100, orderId, status: 'Confirmed', sent: true } });

  const reportStatus = (purchaseOrderId: number, delayDays: number, author = 'DHL', status = 'Stuck in customs') =>
    prisma.purchaseOrderStatusChange.create({
      data: { purchaseOrderId, status, changedAt: '2026-12-10T13:20:00+01:00', author, delayDays },
    });

  const reportException = (purchaseOrderId: number, delayDays: number) =>
    prisma.purchaseOrderException.create({
      data: { purchaseOrderId, type: 'Out of stock', description: 'No red mugs', delayDays, reportedAt: '2026-12-10T13:20:00+01:00' },
    });

  it('makes the order later too, and names the purchase order in the task', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 2);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: 'stuck in customs' });

    expect(await expectedDelivery()).toEqual(new Date('2026-12-22T10:00:00Z'));
    expect(await prisma.delay.findMany()).toEqual([
      expect.objectContaining({ orderId: 1, purchaseOrderId: purchaseOrder.id, author: 'DHL', days: 2, reason: 'stuck in customs' }),
    ]);
    expect(await taskDescriptions()).toEqual([
      `Shipping delay at DHL on order #1 (PO-${purchaseOrder.id}, stuck in customs): 2 days later, now expected on 22 December 2026`,
    ]);
  });

  it('names only the purchase order when there is no reason', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 1, 'Hong Kong', 'Preparing');

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'Hong Kong', reason: null });

    expect(await taskDescriptions()).toEqual([
      `Supplier delay at Hong Kong on order #1 (PO-${purchaseOrder.id}): 1 day later, now expected on 21 December 2026`,
    ]);
  });

  it('counts the exceptions Hong Kong reported too', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 1, 'Hong Kong', 'Preparing');
    await reportException(purchaseOrder.id, 3);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'Hong Kong', reason: 'Out of stock: No red mugs' });

    expect(await prisma.delay.findFirst()).toMatchObject({ days: 4 });
  });

  it('adds only the days that were not added yet', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 2);
    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: 'stuck in customs' });

    await reportStatus(purchaseOrder.id, 1, 'DHL', 'Road accident');
    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: 'road accident' });

    expect((await prisma.delay.findMany()).map((d) => d.days)).toEqual([2, 1]);
    expect(await expectedDelivery()).toEqual(new Date('2026-12-23T10:00:00Z'));
  });

  it('adds nothing when it is reported again without new days', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 2);
    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    expect(await prisma.delay.count()).toBe(1);
    expect(await prisma.task.count()).toBe(1);
  });

  it('only counts the slowest purchase order when the order waits for several', async () => {
    const first = await createPurchaseOrder();
    const second = await createPurchaseOrder();
    await reportStatus(first.id, 3);
    await delayService.addFromPurchaseOrder(first, { author: 'DHL', reason: null });

    // Shorter than the first: the order waits for the first one anyway
    await reportStatus(second.id, 2);
    await delayService.addFromPurchaseOrder(second, { author: 'DHL', reason: null });
    expect((await prisma.delay.findMany()).map((d) => d.days)).toEqual([3]);

    // Now the second is the slowest, by 1 day
    await reportStatus(second.id, 2);
    await delayService.addFromPurchaseOrder(second, { author: 'DHL', reason: null });
    expect((await prisma.delay.findMany()).map((d) => [d.purchaseOrderId, d.days])).toEqual([[first.id, 3], [second.id, 1]]);
    expect(await expectedDelivery()).toEqual(new Date('2026-12-24T10:00:00Z'));
  });

  it('does not count the delays of the order itself as already added', async () => {
    await delayService.add(1, { author: 'Warehouse', days: 5, reason: null });
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 2);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    expect((await prisma.delay.findMany()).map((d) => d.days)).toEqual([5, 2]);
    expect(await expectedDelivery()).toEqual(new Date('2026-12-27T10:00:00Z'));
  });

  it('adds nothing when the purchase order only refills the stock', async () => {
    const purchaseOrder = await createPurchaseOrder(null);
    await reportStatus(purchaseOrder.id, 2);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    expect(await prisma.delay.count()).toBe(0);
  });

  it('adds nothing when the Control Tower does not have the order', async () => {
    const purchaseOrder = await createPurchaseOrder(999);
    await reportStatus(purchaseOrder.id, 2);

    await expect(delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null })).resolves.toBeUndefined();
    expect(await prisma.delay.count()).toBe(0);
  });

  it('adds nothing once the order has its stock and is being picked', async () => {
    await prisma.statusChange.create({
      data: { orderId: 1, author: organizations.Warehouse.id, lastStatus: 'Received', newStatus: PICKING_STATUS },
    });
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 2);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    expect(await prisma.delay.count()).toBe(0);
    expect(await expectedDelivery()).toEqual(new Date('2026-12-20T10:00:00Z'));
  });

  it('adds nothing when the purchase order is on time', async () => {
    const purchaseOrder = await createPurchaseOrder();
    await reportStatus(purchaseOrder.id, 0);

    await delayService.addFromPurchaseOrder(purchaseOrder, { author: 'DHL', reason: null });

    expect(await prisma.delay.count()).toBe(0);
    expect(await prisma.task.count()).toBe(0);
  });
});

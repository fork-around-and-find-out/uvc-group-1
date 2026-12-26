// Unit tests for the tasks about products whose stock went to or below their re-order threshold: npm test
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { StockTaskService } from '../src/services/StockTaskService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { resetDatabase } from './helpers.js';

const stockTaskService = new StockTaskService();
const report = { sku: '02-L-W-00', quantity: 10, threshold: 20 };

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const purchaseOrder = (sku: string, status: string | null) =>
  prisma.purchaseOrder.create({ data: { sku, quantity: 100, status, sent: status !== null } });

describe('a product that went to or below its threshold', () => {
  it('gets a task with its stock and threshold', async () => {
    const { task, created } = await stockTaskService.create(report);

    expect(created).toBe(true);
    expect(task).toEqual({
      id: expect.any(Number),
      sku: '02-L-W-00',
      quantity: 10,
      threshold: 20,
      purchaseOrderId: null,
      createdAt: expect.any(Date),
    });
  });

  it('gets a task also when it is out of stock and its threshold is 0', async () => {
    const { task } = await stockTaskService.create({ ...report, quantity: 0, threshold: 0 });

    expect(task).toMatchObject({ quantity: 0, threshold: 0 });
  });

  it('gets the newest purchase order of the product that the warehouse has not received yet', async () => {
    await purchaseOrder('02-L-W-00', 'Confirmed');
    const newest = await purchaseOrder('02-L-W-00', 'In transit');
    await purchaseOrder('02-L-W-00', 'Received');
    await purchaseOrder('02-L-W-01', 'Confirmed');

    expect((await stockTaskService.create(report)).task).toMatchObject({ purchaseOrderId: newest.id });
  });

  it('gets a purchase order Hong Kong has not reported on yet', async () => {
    const unsent = await purchaseOrder('02-L-W-00', null);

    expect((await stockTaskService.create(report)).task).toMatchObject({ purchaseOrderId: unsent.id });
  });

  it('gets no purchase order when all of them were received', async () => {
    await purchaseOrder('02-L-W-00', 'Received');

    expect((await stockTaskService.create(report)).task).toMatchObject({ purchaseOrderId: null });
  });

  it('gets no purchase order of another product, also when the SKU only differs in case', async () => {
    await purchaseOrder('02-l-w-00', 'Confirmed');
    await purchaseOrder('02-L-W-01', 'Confirmed');

    expect((await stockTaskService.create(report)).task).toMatchObject({ purchaseOrderId: null });
  });

  it('has only one open task: the one it has is sent back as it was', async () => {
    const first = await stockTaskService.create(report);

    const again = await stockTaskService.create({ ...report, quantity: 5, threshold: 30 });

    expect(again).toEqual({ task: first.task, created: false });
    expect(await prisma.stockTask.count()).toBe(1);
  });

  it('gets a new task once the old one is resolved', async () => {
    const first = await stockTaskService.create(report);
    await stockTaskService.delete(first.task.id);

    const next = await stockTaskService.create({ ...report, quantity: 5 });

    expect(next.created).toBe(true);
    expect(next.task).toMatchObject({ quantity: 5 });
    expect(next.task.id).not.toBe(first.task.id);
  });

  it('gets its own task next to the tasks of other products', async () => {
    await stockTaskService.create(report);

    expect(await stockTaskService.create({ ...report, sku: '02-L-W-01' })).toMatchObject({ created: true });
    expect(await prisma.stockTask.count()).toBe(2);
  });
});

describe('the stock tasks', () => {
  it('are an empty list without tasks', async () => {
    expect(await stockTaskService.getAll()).toEqual([]);
  });

  it('are listed oldest first, and paged', async () => {
    for (const sku of ['C', 'A', 'B']) await stockTaskService.create({ ...report, sku });

    expect((await stockTaskService.getAll()).map((t) => t.sku)).toEqual(['C', 'A', 'B']);
    expect((await stockTaskService.getAll({ limit: 2, offset: 1 })).map((t) => t.sku)).toEqual(['A', 'B']);
    expect(await stockTaskService.getAll({ offset: 10 })).toEqual([]);
  });
});

describe('resolving a stock task', () => {
  it('removes it and sends it back', async () => {
    const { task } = await stockTaskService.create(report);

    expect(await stockTaskService.delete(task.id)).toEqual(task);
    expect(await prisma.stockTask.count()).toBe(0);
  });

  it('leaves the other tasks', async () => {
    const { task } = await stockTaskService.create(report);
    await stockTaskService.create({ ...report, sku: '02-L-W-01' });

    await stockTaskService.delete(task.id);

    expect((await stockTaskService.getAll()).map((t) => t.sku)).toEqual(['02-L-W-01']);
  });

  it('is a 404 for a task that does not exist, also when it was resolved already', async () => {
    const { task } = await stockTaskService.create(report);
    await stockTaskService.delete(task.id);

    await expect(stockTaskService.delete(task.id)).rejects.toEqual(new HttpError(404, 'Stock task not found'));
    await expect(stockTaskService.delete(999)).rejects.toEqual(new HttpError(404, 'Stock task not found'));
  });
});

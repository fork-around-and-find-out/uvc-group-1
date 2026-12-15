import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { stockService } from '../src/services/StockService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { stockThresholdInputSchema } from '../src/validation/schemas.js';
import { CONTROL_TOWER_SERVICE_URL } from './testEnv.js';

// Fakes the Control Tower; every purchase order the warehouse makes is recorded here, and is in the list it gives back
let purchaseOrders: Record<string, unknown>[];
let controlTowerAnswer: () => Promise<Response>;

beforeEach(async () => {
  await prisma.orderPart.deleteMany();
  await prisma.order.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.stock.create({ data: { sku: '02-L-W-00', quantity: 400 } });

  purchaseOrders = [];
  controlTowerAnswer = async () => new Response(JSON.stringify({ data: purchaseOrders }), { status: 200 });
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (String(input) === `${CONTROL_TOWER_SERVICE_URL}/purchase-orders` && init?.method === 'POST') {
      purchaseOrders.push(JSON.parse(String(init.body)));
    }
    return controlTowerAnswer();
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the re-order threshold of a product', () => {
  it('is 0 until it is set', async () => {
    expect(await stockService.getBySku('02-L-W-00')).toMatchObject({ quantity: 400, threshold: 0 });
  });

  it('is saved for the product with that SKU, next to its stock level', async () => {
    const item = await stockService.setThreshold('02-L-W-00', { threshold: 150 });

    expect(item).toEqual({ sku: '02-L-W-00', quantity: 400, threshold: 150, fragile: false });
    expect(await stockService.getBySku('02-L-W-00')).toMatchObject({ threshold: 150 });
  });

  it('can be set back to 0', async () => {
    await stockService.setThreshold('02-L-W-00', { threshold: 150 });

    expect(await stockService.setThreshold('02-L-W-00', { threshold: 0 })).toMatchObject({ threshold: 0 });
  });

  it('gives a 404 for an unknown SKU', async () => {
    await expect(stockService.setThreshold('99-X-X-99', { threshold: 10 })).rejects.toEqual(
      new HttpError(404, 'Stock item not found'),
    );
  });

  it('accepts only a whole number of 0 or more', () => {
    expect(stockThresholdInputSchema.safeParse({ threshold: 0 }).success).toBe(true);
    expect(stockThresholdInputSchema.safeParse({ threshold: 150 }).success).toBe(true);
    expect(stockThresholdInputSchema.safeParse({ threshold: -1 }).success).toBe(false);
    expect(stockThresholdInputSchema.safeParse({ threshold: 2.5 }).success).toBe(false);
    expect(stockThresholdInputSchema.safeParse({ threshold: '150' }).success).toBe(false);
    expect(stockThresholdInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('a threshold that puts the stock below it', () => {
  it('reorders the units missing to reach the threshold', async () => {
    const item = await stockService.setThreshold('02-L-W-00', { threshold: 450 });

    expect(item).toMatchObject({ quantity: 400, threshold: 450 });
    expect(purchaseOrders).toEqual([{ sku: '02-L-W-00', quantity: 50 }]);
  });

  it('does not reorder while the stock is still at or above it', async () => {
    await stockService.setThreshold('02-L-W-00', { threshold: 400 });

    expect(purchaseOrders).toHaveLength(0);
  });

  it('reorders only what is not on its way yet when it is raised again', async () => {
    await stockService.setThreshold('02-L-W-00', { threshold: 450 });
    await stockService.setThreshold('02-L-W-00', { threshold: 500 });

    expect(purchaseOrders).toEqual([
      { sku: '02-L-W-00', quantity: 50 },
      { sku: '02-L-W-00', quantity: 50 },
    ]);
  });

  it('does not reorder again when it is saved twice', async () => {
    await stockService.setThreshold('02-L-W-00', { threshold: 450 });
    await stockService.setThreshold('02-L-W-00', { threshold: 450 });

    expect(purchaseOrders).toEqual([{ sku: '02-L-W-00', quantity: 50 }]);
  });

  it('reorders a product that is out of stock once it gets a threshold', async () => {
    await prisma.stock.update({ where: { sku: '02-L-W-00' }, data: { quantity: 0 } });

    await stockService.setThreshold('02-L-W-00', { threshold: 30 });

    expect(purchaseOrders).toEqual([{ sku: '02-L-W-00', quantity: 30 }]);
  });

  it('is still saved when the Control Tower cannot be reached', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    controlTowerAnswer = () => Promise.reject(new TypeError('fetch failed'));

    await expect(stockService.setThreshold('02-L-W-00', { threshold: 450 })).resolves.toMatchObject({ threshold: 450 });
    expect(await stockService.getBySku('02-L-W-00')).toMatchObject({ threshold: 450 });
  });
});

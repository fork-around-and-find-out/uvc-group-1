// Unit tests for the stock levels and re-order thresholds, which the Control Tower asks the warehouse for.
// The warehouse is faked: npm test
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { StockService } from '../src/services/StockService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { json } from './helpers.js';
import { WAREHOUSE_SERVICE_URL } from './testEnv.js';

const stockService = new StockService();
const stock = [
  { sku: '02-L-W-00', quantity: 400, threshold: 150 },
  { sku: '02-L-W-01', quantity: 0, threshold: 0 },
];

let answer: () => Promise<Response>;
let fetchMock: jest.Mock<typeof fetch>;

beforeEach(() => {
  answer = async () => json(200, { meta: {}, data: stock });
  fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(() => answer()) as unknown as jest.Mock<typeof fetch>;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the stock of every product', () => {
  it('is the warehouse\'s', async () => {
    expect(await stockService.getAll()).toEqual(stock);
  });

  it('is asked for with a GET without a body', async () => {
    await stockService.getAll();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${WAREHOUSE_SERVICE_URL}/stock`);
    expect(init).toMatchObject({ method: 'GET', headers: undefined, body: undefined });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('is an empty list when the warehouse has no products', async () => {
    answer = async () => json(200, { data: [] });

    expect(await stockService.getAll()).toEqual([]);
  });
});

describe('setting the re-order threshold of a product', () => {
  it('sends the threshold to the warehouse and gives back the product', async () => {
    answer = async () => json(200, { data: { sku: '02-L-W-00', quantity: 400, threshold: 200 } });

    expect(await stockService.setThreshold('02-L-W-00', { threshold: 200 })).toEqual({ sku: '02-L-W-00', quantity: 400, threshold: 200 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${WAREHOUSE_SERVICE_URL}/stock/02-L-W-00`);
    expect(init).toMatchObject({ method: 'PATCH', headers: { 'Content-Type': 'application/json' } });
    expect(JSON.parse(String(init?.body))).toEqual({ threshold: 200 });
  });

  it('sends a threshold of 0 too', async () => {
    await stockService.setThreshold('02-L-W-00', { threshold: 0 });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ threshold: 0 });
  });

  it.each([
    ['a/b', 'a%2Fb'],
    ['with space', 'with%20space'],
    ['50%', '50%25'],
    ['?x=1&y', '%3Fx%3D1%26y'],
    ['mok-é', 'mok-%C3%A9'],
  ])('keeps the SKU %p in one piece in the URL', async (sku, encoded) => {
    await stockService.setThreshold(sku, { threshold: 1 });

    expect(fetchMock.mock.calls[0][0]).toBe(`${WAREHOUSE_SERVICE_URL}/stock/${encoded}`);
  });
});

describe('a warehouse that says no', () => {
  it('passes its own status and message on, e.g. for an unknown SKU', async () => {
    answer = async () => json(404, { meta: {}, error: { code: 'NOT_FOUND', message: 'Stock item not found' } });

    await expect(stockService.setThreshold('99-X-X-99', { threshold: 1 })).rejects.toEqual(new HttpError(404, 'Stock item not found'));
  });

  it.each([400, 409, 422])('passes a %i on', async (status) => {
    answer = async () => json(status, { error: { message: 'Refused' } });

    await expect(stockService.getAll()).rejects.toEqual(new HttpError(status, 'Refused'));
  });

  it.each([
    ['without a message', { error: {} }],
    ['without an error', { meta: {} }],
  ])('says what it answered %s', async (_kind, body) => {
    answer = async () => json(400, body);

    await expect(stockService.getAll()).rejects.toEqual(new HttpError(400, 'The warehouse answered 400'));
  });

  it('says what it answered when its answer is not JSON', async () => {
    answer = async () => new Response('Bad request', { status: 400 });

    await expect(stockService.getAll()).rejects.toEqual(new HttpError(400, 'The warehouse answered 400'));
  });

  it.each([500, 502, 503])('is a 502 when it fails with a %i, whatever its message', async (status) => {
    answer = async () => json(status, { error: { message: 'SQLITE_BUSY: database is locked' } });

    await expect(stockService.getAll()).rejects.toEqual(new HttpError(502, `The warehouse answered ${status}`));
  });
});

describe('a warehouse that cannot be reached', () => {
  it.each([
    ['is down', new TypeError('fetch failed')],
    ['takes too long', new DOMException('The operation was aborted due to timeout', 'TimeoutError')],
  ])('is a 502 when it %s', async (_kind, error) => {
    answer = () => Promise.reject(error);

    await expect(stockService.setThreshold('02-L-W-00', { threshold: 1 })).rejects.toEqual(
      new HttpError(502, 'The warehouse could not be reached'),
    );
    expect(console.warn).toHaveBeenCalledWith(`The warehouse at ${WAREHOUSE_SERVICE_URL} could not be reached`, error);
  });
});

describe('a warehouse answer without data', () => {
  it('gives nothing back', async () => {
    answer = async () => json(200, { meta: {} });

    expect(await stockService.getAll()).toBeUndefined();
  });

  it('gives nothing back when it is empty', async () => {
    answer = async () => new Response(null, { status: 204 });

    expect(await stockService.getAll()).toBeUndefined();
  });
});

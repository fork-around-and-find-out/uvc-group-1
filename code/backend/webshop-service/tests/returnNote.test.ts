// Unit test for what the Control Tower hears when a customer returns an order (#247, FR28): npm test
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { returnNote } from '../src/services/OrderService.js';
import { orderTrackingService } from '../src/services/OrderTrackingService.js';

describe('a return request sent to the Control Tower', () => {
  afterEach(() => jest.restoreAllMocks());

  it('names the reason and how many of each product come back', () => {
    const note = returnNote('Damaged: the print is smudged', [
      { part: { sku: '02-L-W-00', quantity: 2 }, quantity: 1 },
      { part: { sku: '03-M-B-00', quantity: 1 }, quantity: 1 },
    ]);

    expect(note).toBe('Damaged: the print is smudged (returns 1 of 2 × 02-L-W-00, 1 of 1 × 03-M-B-00)');
  });

  it('goes with the status change, so the Control Tower can make a task of it', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }));

    await orderTrackingService.reportStatusChange(7, 'received', { label: 'return requested', delay: 0 }, 'Wrong size (returns 1 of 1 × 03-M-B-00)');

    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(body).toEqual({
      orderId: 7,
      author: 'Webshop',
      lastStatus: 'received',
      newStatus: 'return requested',
      note: 'Wrong size (returns 1 of 1 × 03-M-B-00)',
    });
  });

  it('sends no note with other status changes', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }));

    await orderTrackingService.reportStatusChange(7, 'in transit', { label: 'received', delay: 0 });

    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).not.toHaveProperty('note');
  });
});

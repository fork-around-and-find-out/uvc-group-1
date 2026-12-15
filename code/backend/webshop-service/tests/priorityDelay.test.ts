// Unit test for the email to GIFTS-4-U's staff about a delayed B2B order (US-026, NFR1): npm test
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { notificationService } from '../src/services/NotificationService.js';

describe('the email about a delayed B2B order', () => {
  afterEach(() => jest.restoreAllMocks());

  it('goes to the staff with the order, its status, the reason and the new date', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});

    await notificationService.sendPriorityDelay(
      { id: 116, status: 'processed', customer: { username: 'Lukas' } },
      'DHL reported a delay of 2 days (staff shortage)',
      2,
      new Date('2026-12-22T12:00:00Z'),
      new Date('2026-12-20T12:00:00Z'),
    );

    const email = String(log.mock.calls[0][0]);
    expect(email).toContain('To: hello@gifts-4-u.com');
    expect(email).toContain('Subject: Priority: B2B order #116 is delayed');
    expect(email).toContain('Order #116 of Lukas (Business account) is delayed by 2 days.');
    expect(email).toContain('Status: processed');
    expect(email).toContain('Reason: DHL reported a delay of 2 days (staff shortage)');
    expect(email).toContain('It is now expected on 22 December 2026, instead of 20 December 2026.');
  });

  it('says day for a delay of one day', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});

    await notificationService.sendPriorityDelay(
      { id: 7, status: 'in transit', customer: { username: 'Lukas' } },
      'DHL reported a delay of 1 day (road accident)',
      1,
      new Date('2026-12-21T12:00:00Z'),
      new Date('2026-12-20T12:00:00Z'),
    );

    expect(String(log.mock.calls[0][0])).toContain('is delayed by 1 day.');
  });
});

// Unit tests for the delays in the customer's email (FR21): npm test
import { describe, expect, it } from '@jest/globals';
import { delayText, delaysBehind } from '../src/lib/delays.js';

const delay = (organization: string, days: number, reason: string | null = null) =>
  ({ organization, days, reason, reportedAt: new Date('2026-12-14T09:00:00Z') });
const payment = delay('Webshop', 2, 'payment delayed');
const customs = delay('DHL', 1, 'stuck in customs');
const production = delay('PRINTZ', 2);

describe('the text of a delay', () => {
  it('names who reported it, the days and the reason', () => {
    expect(delayText(customs)).toBe('DHL reported a delay of 1 day (stuck in customs)');
    expect(delayText(production)).toBe('PRINTZ reported a delay of 2 days');
    expect(delayText(delay('Hong Kong', 3))).toBe('Our supplier in Hong Kong reported a delay of 3 days');
  });
});

describe('the delays behind a change of date', () => {
  it('are the newest ones that add up to the days the date moved', () => {
    expect(delaysBehind([payment, customs], 1)).toEqual([customs]);
    expect(delaysBehind([payment, customs, production], 2)).toEqual([production]);
    expect(delaysBehind([payment, customs, production], 3)).toEqual([customs, production]);
  });

  it('are all of them when they add up to less', () => {
    expect(delaysBehind([customs, production], 10)).toEqual([customs, production]);
  });

  it('are none when nobody reported a delay', () => {
    expect(delaysBehind([], 2)).toEqual([]);
  });
});

// Unit tests for the CET dates of purchase orders and the dates in task descriptions: npm test
import { describe, expect, it } from '@jest/globals';
import { addDays, cetTimestamp, daysLater, formatDay } from '../src/lib/dates.js';

describe('a CET timestamp', () => {
  it('is the Dutch winter time with its +01:00 offset', () => {
    expect(cetTimestamp(new Date('2026-12-10T12:20:00Z'))).toBe('2026-12-10T13:20:00+01:00');
  });

  it('is the Dutch summer time with its +02:00 offset', () => {
    expect(cetTimestamp(new Date('2026-07-01T12:00:00Z'))).toBe('2026-07-01T14:00:00+02:00');
  });

  it('is on the next day, month and year when Dutch time is past midnight already', () => {
    expect(cetTimestamp(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01T00:30:00+01:00');
  });

  it('is the same moment whatever time zone the date was written in', () => {
    expect(cetTimestamp(new Date('2026-12-10T21:20:00+09:00'))).toBe('2026-12-10T13:20:00+01:00');
    expect(cetTimestamp(new Date('2026-12-10T13:20:00+01:00'))).toBe('2026-12-10T13:20:00+01:00');
  });

  it('changes its offset when the clocks go forward and back', () => {
    // Clocks go forward on 29 March 2026 at 01:00 UTC and back on 25 October 2026 at 01:00 UTC
    expect(cetTimestamp(new Date('2026-03-29T00:59:59Z'))).toBe('2026-03-29T01:59:59+01:00');
    expect(cetTimestamp(new Date('2026-03-29T01:00:00Z'))).toBe('2026-03-29T03:00:00+02:00');
    expect(cetTimestamp(new Date('2026-10-25T00:59:59Z'))).toBe('2026-10-25T02:59:59+02:00');
    expect(cetTimestamp(new Date('2026-10-25T01:00:00Z'))).toBe('2026-10-25T02:00:00+01:00');
  });

  it('keeps whole seconds only', () => {
    expect(cetTimestamp(new Date('2026-12-10T12:20:00.999Z'))).toBe('2026-12-10T13:20:00+01:00');
  });

  it('can be read back as the same moment', () => {
    const date = new Date('2026-12-10T12:20:00Z');
    expect(new Date(cetTimestamp(date)).getTime()).toBe(date.getTime());
  });
});

describe('adding days to a date', () => {
  const date = new Date('2026-12-20T10:00:00Z');

  it('moves it that many days', () => {
    expect(addDays(date, 1)).toEqual(new Date('2026-12-21T10:00:00Z'));
    expect(addDays(date, 365)).toEqual(new Date('2027-12-20T10:00:00Z'));
  });

  it('keeps the same date for 0 days', () => {
    expect(addDays(date, 0)).toEqual(date);
  });

  it('goes back for a negative number of days', () => {
    expect(addDays(date, -20)).toEqual(new Date('2026-11-30T10:00:00Z'));
  });

  it('goes on into the next month and year', () => {
    expect(addDays(new Date('2026-12-31T10:00:00Z'), 1)).toEqual(new Date('2027-01-01T10:00:00Z'));
    expect(addDays(new Date('2027-02-28T10:00:00Z'), 1)).toEqual(new Date('2027-03-01T10:00:00Z'));
  });

  it('knows leap years', () => {
    expect(addDays(new Date('2028-02-28T10:00:00Z'), 1)).toEqual(new Date('2028-02-29T10:00:00Z'));
  });

  it('gives a new date and leaves the one it got alone', () => {
    const later = addDays(date, 3);

    expect(later).not.toBe(date);
    expect(date).toEqual(new Date('2026-12-20T10:00:00Z'));
  });
});

describe('a CET timestamp a number of days later', () => {
  it('is that many days later, in CET', () => {
    expect(daysLater('2026-12-25T13:00:00+01:00', 2)).toBe('2026-12-27T13:00:00+01:00');
  });

  it('is the same moment for 0 days, written in CET', () => {
    expect(daysLater('2026-12-25T13:00:00+01:00', 0)).toBe('2026-12-25T13:00:00+01:00');
    expect(daysLater('2026-12-25T12:00:00Z', 0)).toBe('2026-12-25T13:00:00+01:00');
  });

  it('is null while there is no date yet', () => {
    expect(daysLater(null, 0)).toBeNull();
    expect(daysLater(null, 5)).toBeNull();
  });

  it('adds whole days of 24 hours, so the Dutch time moves an hour when the clocks change', () => {
    expect(daysLater('2026-03-28T12:00:00+01:00', 1)).toBe('2026-03-29T13:00:00+02:00');
  });
});

describe('a day for people to read', () => {
  it('is the day, month and year in English', () => {
    expect(formatDay(new Date('2026-12-21T10:00:00Z'))).toBe('21 December 2026');
    expect(formatDay(new Date('2027-01-01T10:00:00Z'))).toBe('1 January 2027');
  });

  it('is the day in the Netherlands, not in UTC', () => {
    expect(formatDay(new Date('2026-12-20T23:30:00Z'))).toBe('21 December 2026');
    expect(formatDay(new Date('2026-07-20T22:30:00Z'))).toBe('21 July 2026');
  });
});

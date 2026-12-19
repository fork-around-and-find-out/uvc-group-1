// #268: an order is projected late when it will arrive after its deadline, 5 days after it was placed
import { describe, expect, it } from 'vitest';

import { DELIVERY_DAYS, projectedDaysLate, taskUrgency } from '#lib/controlTower.svelte.ts';
import type { Customer } from '#lib/sampleData.ts';

// Placed on 1 December at noon, so its deadline is 6 December at noon
const ORDERED = '2026-12-01T12:00:00.000Z';
const BEFORE_DEADLINE = new Date('2026-12-03T12:00:00.000Z');
const AFTER_DEADLINE = new Date('2026-12-09T12:00:00.000Z');

describe('projected late (#268)', () => {
	it('gives an order 5 days', () => {
		expect(DELIVERY_DAYS).toBe(5);
	});

	it('is not late when the order will arrive by its deadline', () => {
		expect(projectedDaysLate('2026-12-05T12:00:00.000Z', ORDERED, BEFORE_DEADLINE)).toBe(0);
		expect(projectedDaysLate('2026-12-06T12:00:00.000Z', ORDERED, BEFORE_DEADLINE)).toBe(0);
	});

	it('is projected late before the deadline when the expected delivery is after it', () => {
		// Expected on 8 December: 2 days after the deadline, although that has not passed yet
		expect(projectedDaysLate('2026-12-08T12:00:00.000Z', ORDERED, BEFORE_DEADLINE)).toBe(2);
		// Part of a day counts as a whole day
		expect(projectedDaysLate('2026-12-06T13:00:00.000Z', ORDERED, BEFORE_DEADLINE)).toBe(1);
	});

	it('counts from today when the expected delivery has passed and the order is not there yet', () => {
		// Expected on 5 December, still not there on 9 December: 3 days past the deadline
		expect(projectedDaysLate('2026-12-05T12:00:00.000Z', ORDERED, AFTER_DEADLINE)).toBe(3);
	});

	it('is not late for a later expected delivery alone, only for the 5-day deadline', () => {
		// Moved from 4 to 6 December by a delay: still on time
		expect(projectedDaysLate('2026-12-06T12:00:00.000Z', ORDERED, BEFORE_DEADLINE)).toBe(0);
	});

	it('without the order date, is late once the expected delivery has passed', () => {
		expect(projectedDaysLate('2026-12-07T12:00:00.000Z', undefined, AFTER_DEADLINE)).toBe(2);
		expect(projectedDaysLate('2026-12-10T12:00:00.000Z', undefined, AFTER_DEADLINE)).toBe(0);
	});
});

describe('task urgency (#268)', () => {
	const consumer: Customer = { name: 'Customer', type: 'B2C', email: 'customer@example.com', phone: '+31600000000' };
	const business: Customer = { ...consumer, type: 'B2B' };

	it('is Medium for a projected late order that is not overdue yet', () => {
		expect(taskUrgency({ orderOverdue: false, customer: consumer })).toBe('Medium');
	});

	it('is High for an overdue order', () => {
		expect(taskUrgency({ orderOverdue: true, customer: consumer })).toBe('High');
	});

	it('is High for a business customer', () => {
		expect(taskUrgency({ orderOverdue: false, customer: business })).toBe('High');
	});
});

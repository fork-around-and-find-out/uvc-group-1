// Smoke tests: the page renders without crashing and shows every column, and the filters and notes from the issue hold.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { AT_PRINTZ, AWAITING_BLANKS, PICKED_UP, blanksArrived, orders, ordersFor } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';

describe('PRINTZ orders page', () => {
	it('renders the table with every column the issue asks for', () => {
		const html = render(Orders).body;
		for (const heading of ['PRINTZ order', 'GFU order', 'SKU', 'Quantity', 'Customisation']) expect(html).toContain(heading);
		for (const order of orders) expect(html).toContain(order.sku);
	});

	it('shows ready-made products too, without customisation', () => {
		const html = render(Orders).body;
		expect(orders.some((order) => !order.customisation)).toBe(true);
		expect(html).toContain('No customisation (ready-made)');
	});

	it('shows orders whose blanks are still on their way', () => {
		const html = render(Orders).body;
		expect(html).toContain('Expected');
		expect(html).toContain('Arrived');
	});

	it('renders the PRINTZ header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Production portal');
		expect(html).toContain('page content');
	});
});

describe('Orders and filters', () => {
	it('gives every product of a GFU order its own PRINTZ order', () => {
		const partsOfOrder = orders.filter((order) => order.gfuOrderId === 100001);
		expect(partsOfOrder.length).toBeGreaterThan(1);
		expect(new Set(partsOfOrder.map((order) => order.id)).size).toBe(partsOfOrder.length);
	});

	it('filters on where the order is, with every order in exactly one place', () => {
		expect(ordersFor('all')).toHaveLength(orders.length);
		expect(ordersFor('on-the-way').every((order) => order.status === AWAITING_BLANKS)).toBe(true);
		expect(ordersFor('at-printz').every((order) => AT_PRINTZ.includes(order.status))).toBe(true);
		expect(ordersFor('picked-up').every((order) => order.status === PICKED_UP)).toBe(true);
		const inAPlace = ordersFor('on-the-way').length + ordersFor('at-printz').length + ordersFor('picked-up').length;
		expect(inAPlace).toBe(orders.length);
		expect(ordersFor('customised').every((order) => order.customisation)).toBe(true);
	});
});

// Review feedback: the arrival and the status must never contradict each other
describe('Status and arrival match', () => {
	it('only orders awaiting their blanks show an expected arrival', () => {
		for (const order of orders) {
			expect(blanksArrived(order)).toBe(order.status !== AWAITING_BLANKS);
		}
	});

	it('shows Expected exactly as often as there are orders awaiting blanks, and Arrived for the rest', () => {
		const html = render(Orders).body;
		const count = (word: string) => html.split(`>${word}`).length - 1;
		expect(count('Expected')).toBe(ordersFor('on-the-way').length);
		expect(count('Arrived')).toBe(orders.length - ordersFor('on-the-way').length);
	});

	it('never has an arrival date in the future for blanks that already arrived', () => {
		const today = '2026-11-24'; // AS_OF in the sample data
		for (const order of orders) {
			if (blanksArrived(order)) expect(order.arrivalDate <= today).toBe(true);
			else expect(order.arrivalDate > today).toBe(true);
		}
	});
});

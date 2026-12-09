// Smoke tests: the page renders without crashing and shows every column, and the numbers, delays and filters are right.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { gfuNumber, hongKongNumber, orders, ordersWithStatus, statuses } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';

describe('Hong Kong orders page', () => {
	it('renders the table with every column the issue asks for', () => {
		const html = render(Orders).body;
		for (const heading of ['Hong Kong order', 'GIFTS-4-U order', 'SKU', 'Quantity', 'Status']) expect(html).toContain(heading);
		for (const order of orders) {
			expect(html).toContain(hongKongNumber(order));
			expect(html).toContain(gfuNumber(order));
		}
	});

	it('shows the delay of orders that are out of stock', () => {
		const html = render(Orders).body;
		const outOfStock = ordersWithStatus('Out of stock');
		expect(outOfStock.length).toBeGreaterThan(0);
		for (const order of outOfStock) {
			expect(order.delayDays).toBeGreaterThan(0);
			expect(html).toContain(`+${order.delayDays} days delay`);
		}
	});

	it('renders the Hong Kong header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Supplier portal');
		expect(html).toContain('page content');
	});
});

describe('Order numbers and filters', () => {
	it('gives the Hong Kong and GIFTS-4-U numbers different prefixes', () => {
		const order = orders[0];
		expect(hongKongNumber(order)).toMatch(/^HKN-/);
		expect(gfuNumber(order)).toMatch(/^PO-/);
	});

	it('shows only the orders with the chosen status', () => {
		expect(ordersWithStatus('All')).toHaveLength(orders.length);
		for (const status of statuses) {
			expect(ordersWithStatus(status).every((order) => order.status === status)).toBe(true);
		}
	});
});

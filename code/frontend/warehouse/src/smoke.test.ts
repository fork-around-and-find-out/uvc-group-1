// Smoke tests: both pages render without crashing and show their tables, and the filters pick the right rows.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

// The layout reads the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import { belowReorderPoint, orders, ordersWithStatus, stock, stockStatus } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import Stock from './routes/stock/+page.svelte';

describe('Warehouse pages', () => {
	it('renders the orders table with order numbers, SKUs, quantities and statuses', () => {
		const html = render(Orders).body;
		for (const heading of ['Order', 'SKU', 'Quantity', 'Status']) expect(html).toContain(heading);
		for (const order of orders) expect(html).toContain(String(order.id));
		expect(html).toContain('Processing');
	});

	it('renders the stock table with the quantity in stock per SKU', () => {
		const html = render(Stock).body;
		for (const item of stock) expect(html).toContain(item.sku);
		expect(html).toContain('In stock');
		expect(html).toContain('Out of stock');
		// Review feedback: one stock quantity per SKU, no separate available and reserved stock
		expect(html).not.toContain('Reserved');
		expect(html).not.toContain('Available');
	});

	it('renders the header with both pages and marks the current one', () => {
		page.url = new URL('http://localhost/stock');
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Warehouse');
		expect(html).toContain('href="/stock" class="active"');
		expect(html).toContain('page content');
	});
});

describe('Filters', () => {
	it('shows only the orders with the chosen status', () => {
		expect(ordersWithStatus('All')).toHaveLength(orders.length);
		const processing = ordersWithStatus('Processing');
		expect(processing.length).toBeGreaterThan(0);
		expect(processing.every((order) => order.status === 'Processing')).toBe(true);
	});

	it('gives the right stock status and lists the SKUs below their reorder point', () => {
		expect(stockStatus({ sku: 'A', product: 'A', quantity: 0, threshold: 10 })).toBe('Out of stock');
		expect(stockStatus({ sku: 'B', product: 'B', quantity: 5, threshold: 10 })).toBe('Low stock');
		expect(stockStatus({ sku: 'C', product: 'C', quantity: 50, threshold: 10 })).toBe('OK');
		expect(belowReorderPoint().map((item) => item.sku)).toEqual(['02 L W', '03 M W', '06 M B', '03 M P']);
	});
});

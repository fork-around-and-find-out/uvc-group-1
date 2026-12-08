// Smoke tests: the page renders without crashing and shows every column, and the filters and notes from the issue hold.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { orders, ordersFor } from '#lib/sampleData.ts';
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

	it('filters on arrived, on its way and customised orders', () => {
		expect(ordersFor('all')).toHaveLength(orders.length);
		expect(ordersFor('arrived').every((order) => order.arrived)).toBe(true);
		expect(ordersFor('on-the-way').every((order) => !order.arrived)).toBe(true);
		expect(ordersFor('arrived').length + ordersFor('on-the-way').length).toBe(orders.length);
		expect(ordersFor('customised').every((order) => order.customisation)).toBe(true);
	});
});

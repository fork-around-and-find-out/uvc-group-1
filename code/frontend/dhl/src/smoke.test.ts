// Smoke tests: the page renders without crashing and shows every column, and the tags and filters are right.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { formatDimensions, formatWeight, isInternational, orders, ordersFor } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';

describe('DHL orders page', () => {
	it('renders the table with every column the issue asks for', () => {
		const html = render(Orders).body;
		for (const heading of ['DHL order', 'GFU order', 'Route', 'Dimensions', 'Tags']) expect(html).toContain(heading);
		for (const order of orders) {
			expect(html).toContain(order.id);
			expect(html).toContain(String(order.gfuOrderId));
		}
		for (const tag of ['International', 'Domestic', 'Fragile']) expect(html).toContain(tag);
	});

	it('renders the DHL header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Shipment portal');
		expect(html).toContain('page content');
	});
});

describe('Tags, filters and formatting', () => {
	it('marks only the route from Hong Kong as international', () => {
		const order = orders[0];
		expect(isInternational({ ...order, route: 'Hong Kong - warehouse' })).toBe(true);
		expect(isInternational({ ...order, route: 'warehouse - PRINTZ' })).toBe(false);
		expect(isInternational({ ...order, route: 'PRINTZ - customer' })).toBe(false);
	});

	it('filters on international, domestic and fragile orders', () => {
		expect(ordersFor('all')).toHaveLength(orders.length);
		expect(ordersFor('international').every(isInternational)).toBe(true);
		expect(ordersFor('domestic').some(isInternational)).toBe(false);
		expect(ordersFor('international').length + ordersFor('domestic').length).toBe(orders.length);
		expect(ordersFor('fragile').every((order) => order.fragile)).toBe(true);
	});

	it('shows dimensions in centimetres and weight in kilograms', () => {
		const order = { ...orders[0], heightMillimeters: 600, widthMillimeters: 400, depthMillimeters: 300 };
		expect(formatDimensions(order)).toBe('60 × 40 × 30 cm');
		expect(formatWeight(450)).toBe('0.45 kg');
	});
});

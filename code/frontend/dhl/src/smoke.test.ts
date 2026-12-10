// Smoke tests: the page renders without crashing and shows every column, the tags and filters are right,
// and the orders are loaded from the dhl-service through the API gateway.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { API_URL, type ApiDhlOrder } from '#lib/api.ts';
import { formatDimensions, formatWeight, isInternational, ordersFor, toDhlOrders } from '#lib/dhl.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import { load, type OrdersData } from './routes/+page.ts';

// What the dhl-service sends: its statuses, and orders on each route
const status = (id: number, label: string) => ({ id, label, description: label, delayDays: 0 });
const [received, processing, shipped, delivered, cancelled] = [
	status(1, 'received'),
	status(2, 'processing'),
	status(3, 'shipped'),
	status(4, 'delivered'),
	status(5, 'cancelled')
];
const order = (id: number, route: string, orderStatus: ApiDhlOrder['orderStatus'], fragile: boolean): ApiDhlOrder => ({
	id,
	gfuOrderId: 100000 + id,
	route,
	weightGrams: 24000,
	heightMillimeters: 600,
	widthMillimeters: 400,
	depthMillimeters: 400,
	fragile,
	orderStatus
});
const backendOrders: ApiDhlOrder[] = [
	order(1, 'Hong Kong - warehouse', shipped, true),
	order(2, 'warehouse - PRINTZ', received, false),
	order(3, 'PRINTZ - customer', processing, true),
	// DHL no longer has these two, so the page doesn't show them
	order(4, 'PRINTZ - customer', delivered, false),
	order(5, 'Hong Kong - warehouse', cancelled, false)
];

// A fetch that answers like the API gateway, { meta, data }
function fakeGateway(answers: Record<string, { status?: number; data?: unknown }>) {
	return vi.fn(async (url: string | URL | Request) => {
		const answer = answers[String(url).replace(API_URL, '')];
		if (!answer) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 });
		return new Response(JSON.stringify({ meta: {}, data: answer.data }), { status: answer.status ?? 200 });
	});
}

// Runs the page's load function against a fake gateway; it only uses the event's fetch
const loadWith = (fetchFn: ReturnType<typeof fakeGateway>) => load({ fetch: fetchFn } as unknown as Parameters<typeof load>[0]);
const loadOrders = () => loadWith(fakeGateway({ '/dhl/orders': { data: backendOrders } }));
const renderOrders = (data: OrdersData) => render(Orders, { props: { data } }).body;

describe('DHL orders page', () => {
	it('renders the table with every column the issue asks for', async () => {
		const data = await loadOrders();
		const html = renderOrders(data);
		for (const heading of ['DHL order', 'GFU order', 'Route', 'Dimensions', 'Tags']) expect(html).toContain(heading);
		for (const o of data.orders) expect(html).toContain(String(o.gfuOrderId));
		for (const tag of ['International', 'Domestic', 'Fragile']) expect(html).toContain(tag);
		expect(html).toContain('Hong Kong → warehouse');
		expect(html).toContain('60 × 40 × 40 cm');
		expect(html).toContain('Shipped');
		expect(html).toContain('Fragile · 2');
	});

	it('renders the DHL header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Shipment portal');
		expect(html).toContain('page content');
	});
});

describe('Backend', () => {
	it('loads the orders from the dhl-service through the API gateway', async () => {
		const fetchFn = fakeGateway({ '/dhl/orders': { data: backendOrders } });
		const data = await loadWith(fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/dhl/orders`);
		expect(data.loadFailed).toBe(false);
	});

	it('only shows the orders DHL still has, with readable statuses', async () => {
		const { orders } = await loadOrders();
		expect(orders.map((o) => o.id)).toEqual([1, 2, 3]);
		expect(orders.map((o) => o.status)).toEqual(['Shipped', 'Received', 'Processing']);
	});

	it('opens the page empty and says so when the dhl-service can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const data = await loadWith(fakeGateway({ '/dhl/orders': { status: 502 } }));
		expect(data).toMatchObject({ orders: [], loadFailed: true });
		expect(renderOrders(data)).toContain('could not be reached');
	});
});

describe('Tags, filters and formatting', () => {
	const orders = toDhlOrders(backendOrders);

	it('marks only the route from Hong Kong as international', () => {
		const o = orders[0];
		expect(isInternational({ ...o, route: 'Hong Kong - warehouse' })).toBe(true);
		expect(isInternational({ ...o, route: 'warehouse - PRINTZ' })).toBe(false);
		expect(isInternational({ ...o, route: 'PRINTZ - customer' })).toBe(false);
	});

	it('filters on international, domestic and fragile orders', () => {
		expect(ordersFor(orders, 'all')).toHaveLength(orders.length);
		expect(ordersFor(orders, 'international').map((o) => o.id)).toEqual([1]);
		expect(ordersFor(orders, 'domestic').map((o) => o.id)).toEqual([2, 3]);
		expect(ordersFor(orders, 'fragile').map((o) => o.id)).toEqual([1, 3]);
	});

	it('shows dimensions in centimetres and weight in kilograms', () => {
		const o = { ...orders[0], heightMillimeters: 600, widthMillimeters: 400, depthMillimeters: 300 };
		expect(formatDimensions(o)).toBe('60 × 40 × 30 cm');
		expect(formatWeight(450)).toBe('0.45 kg');
	});
});

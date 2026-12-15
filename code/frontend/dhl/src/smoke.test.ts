// Smoke tests: the page renders without crashing and shows every column, the tags and filters are right,
// and the orders are loaded from the dhl-service through the API gateway.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { API_URL, changeOrderStatus, type ApiDhlOrder } from '#lib/api.ts';
import { formatDimensions, formatWeight, isInternational, ordersFor, statusesFor, statusOptionLabel, toDhlOrders } from '#lib/dhl.ts';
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
const backendStatuses = [received, processing, shipped, delivered, cancelled];
const gatewayAnswers = { '/dhl/orders': { data: backendOrders }, '/dhl/statuses': { data: backendStatuses } };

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
const loadOrders = () => loadWith(fakeGateway(gatewayAnswers));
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

	it('shows what comes from Hong Kong as a purchase order, and the other orders with their own number', async () => {
		const html = renderOrders(await loadOrders());
		expect(html).toContain('PO-100001');
		expect(html).toContain('<td>100002</td>');
		expect(html).toContain('<td>100003</td>');
	});

	it('renders the DHL header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Shipment portal');
		expect(html).toContain('page content');
	});
});

describe('Backend', () => {
	it('loads the orders and statuses from the dhl-service through the API gateway', async () => {
		const fetchFn = fakeGateway(gatewayAnswers);
		const data = await loadWith(fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/dhl/orders`);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/dhl/statuses`);
		expect(data.loadFailed).toBe(false);
		expect(data.statuses).toHaveLength(backendStatuses.length);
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

describe('Changing the status of an order', () => {
	it('shows a status picker per order with every status, on the status the order has', async () => {
		const html = renderOrders(await loadOrders());
		expect(html).toContain('aria-label="Status of DHL order 1"');
		for (const s of ['Received', 'Processing', 'Shipped', 'Delivered', 'Cancelled']) expect(html).toContain(`>${s}</option>`);
		expect(html).toMatch(/<option value="3"[^>]*selected[^>]*>Shipped<\/option>/);
	});

	it('posts the new status to the dhl-service through the API gateway', async () => {
		const updated = { ...backendOrders[1], orderStatus: shipped };
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ meta: {}, data: updated }), { status: 200 }));
		expect(await changeOrderStatus(2, 3, fetchFn)).toEqual(updated);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/dhl/orders/2/status`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ statusId: 3 })
		});
	});

	it('fails with the message of the dhl-service when it refuses the change', async () => {
		const fetchFn = vi.fn(
			async () => new Response(JSON.stringify({ meta: {}, error: { code: 'NOT_FOUND', message: 'Status not found' } }), { status: 404 })
		);
		await expect(changeOrderStatus(2, 99, fetchFn)).rejects.toThrow('Status not found');
	});

	it('names each status with its delay', () => {
		expect(statusOptionLabel({ id: 4, label: 'staff shortage', description: '', delayDays: 2 })).toBe('Staff shortage (+2 days)');
		expect(statusOptionLabel({ id: 5, label: 'road accident', description: '', delayDays: 1 })).toBe('Road accident (+1 day)');
		expect(statusOptionLabel(received)).toBe('Received');
	});
});

describe('Customs', () => {
	const customs = { ...status(6, 'stuck in customs'), delayDays: 1 };

	it('offers Stuck in customs only for the order from Hong Kong', async () => {
		const answers = { ...gatewayAnswers, '/dhl/statuses': { data: [...backendStatuses, customs] } };
		const html = renderOrders(await loadWith(fakeGateway(answers)));
		// Three orders: one from Hong Kong, two on the routes inside the Netherlands
		expect(html.match(/>Delivered<\/option>/g)).toHaveLength(3);
		expect(html.match(/>Stuck in customs \(\+1 day\)<\/option>/g)).toHaveLength(1);
	});

	it('still shows it for an order that already has it', () => {
		const [domestic] = toDhlOrders([order(2, 'warehouse - PRINTZ', customs, false)]);
		expect(statusesFor(domestic, [processing, customs])).toEqual([processing, customs]);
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

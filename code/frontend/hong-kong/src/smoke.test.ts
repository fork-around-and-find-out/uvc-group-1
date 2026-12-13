// Smoke tests: the page loads its data from the gateway, renders without crashing and shows every column,
// and the numbers, delays, filters and error notices are right. The gateway is faked, so no backend is needed.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { API_URL, changeStatus, reportException } from '#lib/api.ts';
import { formatExpectedArrival, gfuNumber, hongKongNumber, ordersWithStatus, type HongKongData } from '#lib/hongKong.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import { load } from './routes/+page.ts';

const statuses = [
	{ id: 1, label: 'Confirmed', description: 'Hong Kong has confirmed the purchase order', delay: 0 },
	{ id: 2, label: 'Preparing', description: 'The goods are being prepared', delay: 0 },
	{ id: 3, label: 'Ready for pickup', description: 'The goods are ready for DHL to pick up', delay: 0 }
];

const order = (id: number, sku: string, quantity: number, statusId: number, delayDays: number, expectedArrival: string | null) => ({
	id,
	gfuOrderId: 100000 + id,
	sku,
	quantity,
	statusId,
	status: statuses[statusId - 1],
	delayDays,
	expectedArrival
});

const orders = [
	order(1, '02-L-W-01', 8216, 1, 0, '2026-12-25T13:00:00+01:00'),
	order(2, '06-M-W-00', 7140, 2, 5, '2026-12-30T13:00:00+01:00'),
	// From before the expected arrival was calculated; the webshop does not know this SKU
	order(3, '03-M-B-01', 3340, 3, 0, null)
];

const products = [
	{ sku: '02-L-W-01', title: 'Mug · Large · White' },
	{ sku: '06-M-W-00', title: 'Cushion · Medium · White' }
];

const ok = (data: unknown) => new Response(JSON.stringify({ meta: {}, data }), { status: 200 });

// Answers every path in answers, and 404 for anything else (a service that is down)
function fakeGateway(answers: Record<string, unknown>) {
	const calls: string[] = [];
	const fetchFn = async (url: RequestInfo | URL) => {
		const path = String(url).replace(API_URL, '');
		calls.push(path);
		return answers[path] !== undefined ? ok(answers[path]) : new Response('Not found', { status: 404 });
	};
	return { fetchFn, calls };
}

// What the Control Tower knows: the first two are still in Hong Kong, DHL has the third
const purchaseOrders = [
	{ id: 100001, status: 'Confirmed' },
	{ id: 100002, status: 'Preparing' },
	{ id: 100003, status: 'In transit' }
];

const everything = {
	'/hong-kong/orders': orders,
	'/hong-kong/statuses': statuses,
	'/webshop/products': products,
	'/control-tower/purchase-orders': purchaseOrders
};

async function loadWith(answers: Record<string, unknown>) {
	const { fetchFn } = fakeGateway(answers);
	return (await load({ fetch: fetchFn } as unknown as Parameters<typeof load>[0])) as HongKongData;
}

const renderPage = (data: HongKongData) => render(Orders, { props: { data } }).body;

describe('Loading the orders', () => {
	it('asks the gateway for the orders, the statuses, the product names and where they are now', async () => {
		const gateway = fakeGateway(everything);
		await load({ fetch: gateway.fetchFn } as unknown as Parameters<typeof load>[0]);
		expect(gateway.calls.sort()).toEqual(['/control-tower/purchase-orders', '/hong-kong/orders', '/hong-kong/statuses', '/webshop/products']);
	});

	it('matches every order with its product name, its delay and its expected arrival', async () => {
		const data = await loadWith(everything);
		expect(data.loadFailed).toBe(false);
		expect(data.statuses.map((status) => status.label)).toEqual(['Confirmed', 'Preparing', 'Ready for pickup']);
		expect(data.orders[0]).toMatchObject({
			id: 1,
			gfuOrderId: 100001,
			product: 'Mug · Large · White',
			statusId: 1,
			status: 'Confirmed',
			delayDays: 0,
			expectedArrival: '2026-12-25T13:00:00+01:00'
		});
		expect(data.orders[1]).toMatchObject({ status: 'Preparing', delayDays: 5 });
		// The webshop does not know this SKU
		expect(data.orders[2].product).toBeNull();
	});

	it('reports a failure when the hong-kong-service is down', async () => {
		const data = await loadWith({ '/webshop/products': products });
		expect(data.loadFailed).toBe(true);
		expect(data.orders).toEqual([]);
		expect(renderPage(data)).toContain('could not be reached');
	});

	it('still shows the orders, without product names, when only the webshop is down', async () => {
		const data = await loadWith({ '/hong-kong/orders': orders, '/hong-kong/statuses': statuses });
		expect(data.loadFailed).toBe(false);
		expect(data.productsFailed).toBe(true);
		const html = renderPage(data);
		expect(html).toContain('product names are missing');
		expect(html).toContain('02-L-W-01');
		expect(html).not.toContain('Mug · Large · White');
	});
});

describe('Hong Kong orders page', () => {
	it('renders the table with every column', async () => {
		const data = await loadWith(everything);
		const html = renderPage(data);
		for (const heading of ['Hong Kong order', 'GIFTS-4-U order', 'SKU', 'Quantity', 'Status', 'Expected arrival', 'Actions']) {
			expect(html).toContain(heading);
		}
		for (const order of data.orders) {
			expect(html).toContain(hongKongNumber(order));
			expect(html).toContain(gfuNumber(order));
		}
		expect(html).toContain('Cushion · Medium · White');
		expect(html).toContain('8,216');
		expect(html).toContain('25 Dec 2026 · 13:00 CET');
		expect(html).toContain('Report delay');
		expect(html).toContain('Report exception');
		// The exception form only opens after clicking Report exception
		expect(html).not.toContain('Report an exception on');
		expect(html).not.toContain('could not be reached');
	});

	it('shows the delay Hong Kong reported', async () => {
		const html = renderPage(await loadWith(everything));
		expect(html).toContain('+5 days delay');
		expect(html.match(/days delay/g)).toHaveLength(1);
	});

	it('shows where an order is once DHL has it, and that Hong Kong can not change it anymore', async () => {
		const html = renderPage(await loadWith(everything));
		expect(html.match(/DHL: /g)).toHaveLength(1);
		expect(html).toContain('DHL: In transit');
		// Its status, Report delay and Report exception; the other two orders can still change
		expect(html.match(/ disabled/g)).toHaveLength(3);
	});

	it('can not change an order that is ready for pickup, also before DHL has reported it', async () => {
		const stillInHongKong = [
			{ id: 100001, status: 'Confirmed' },
			{ id: 100002, status: 'Preparing' },
			{ id: 100003, status: 'Ready for pickup' }
		];
		const html = renderPage(await loadWith({ ...everything, '/control-tower/purchase-orders': stillInHongKong }));
		expect(html).not.toContain('DHL: ');
		expect(html.match(/ disabled/g)).toHaveLength(3);
	});

	it('shows that GIFTS-4-U received an order', async () => {
		const html = renderPage(await loadWith({ ...everything, '/control-tower/purchase-orders': [{ id: 100003, status: 'Received' }] }));
		expect(html).toContain('Received by GIFTS-4-U');
		expect(html).not.toContain('DHL: ');
	});

	it('still shows the orders when the Control Tower is down', async () => {
		const data = await loadWith({ ...everything, '/control-tower/purchase-orders': undefined });
		expect(data.loadFailed).toBe(false);
		expect(data.orders.every((order) => order.shipping === null)).toBe(true);
	});

	it('renders the Hong Kong header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Supplier portal');
		expect(html).toContain('page content');
	});
});

describe('Order numbers, dates and filters', () => {
	it('gives the Hong Kong and GIFTS-4-U numbers different prefixes', async () => {
		const [first] = (await loadWith(everything)).orders;
		expect(hongKongNumber(first)).toBe('HKN-1');
		expect(gfuNumber(first)).toBe('PO-100001');
	});

	it('shows the expected arrival in CET, or a dash when there is none', () => {
		expect(formatExpectedArrival('2026-12-25T13:00:00+01:00')).toBe('25 Dec 2026 · 13:00 CET');
		expect(formatExpectedArrival(null)).toBe('—');
	});

	it('shows only the orders with the chosen status', async () => {
		const data = await loadWith(everything);
		expect(ordersWithStatus(data.orders, 'All')).toHaveLength(data.orders.length);
		for (const status of data.statuses) {
			const shown = ordersWithStatus(data.orders, status.label);
			expect(shown).toHaveLength(1);
			expect(shown.every((order) => order.status === status.label)).toBe(true);
		}
	});
});

describe('Changing an order', () => {
	it('sends a status change, a delay and an exception to the gateway', async () => {
		const sent: { url: string; body: string }[] = [];
		vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
			sent.push({ url: url, body: String(options.body) });
			return ok({});
		});
		await changeStatus(1, 2);
		await changeStatus(1, 2, 3);
		await reportException(1, { type: 'Incident', description: 'Fire in the factory', delayDays: 5 });
		vi.unstubAllGlobals();
		expect(sent).toEqual([
			{ url: `${API_URL}/hong-kong/orders/1/status`, body: '{"statusId":2}' },
			{ url: `${API_URL}/hong-kong/orders/1/status`, body: '{"statusId":2,"delayDays":3}' },
			{
				url: `${API_URL}/hong-kong/orders/1/exceptions`,
				body: '{"type":"Incident","description":"Fire in the factory","delayDays":5}'
			}
		]);
	});
});

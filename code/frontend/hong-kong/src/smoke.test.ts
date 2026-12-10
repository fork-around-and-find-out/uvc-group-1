// Smoke tests: the page loads its data from the gateway, renders without crashing and shows every column,
// and the numbers, delays, filters and error notices are right. The gateway is faked, so no backend is needed.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { API_URL } from '#lib/api.ts';
import { gfuNumber, hongKongNumber, ordersWithStatus, type HongKongData } from '#lib/hongKong.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import { load } from './routes/+page.ts';

const statuses = [
	{ id: 1, label: 'Received', description: 'Order received', delay: 0 },
	{ id: 2, label: 'Processing', description: 'Order is being processed', delay: 0 },
	{ id: 3, label: 'Out of stock', description: 'Waiting for new stock', delay: 5 },
	{ id: 4, label: 'Shipped', description: 'Order has been shipped', delay: 0 }
];

const order = (id: number, sku: string, quantity: number, statusId: number) => ({
	id,
	gfuOrderId: 100000 + id,
	sku,
	quantity,
	statusId,
	status: statuses[statusId - 1]
});

const orders = [order(1, '02-L-W-01', 8216, 1), order(2, '06-M-W-00', 7140, 2), order(3, '03-M-P-00', 150, 3), order(4, '03-M-B-01', 3340, 4)];

const products = [
	{ sku: '02-L-W-01', title: 'Mug · Large · White' },
	{ sku: '06-M-W-00', title: 'Cushion · Medium · White' },
	{ sku: '03-M-P-00', title: 'T-shirt · Medium · Pink' }
];

const ok = (data: unknown) => new Response(JSON.stringify({ meta: {}, data }), { status: 200 });

// Answers every path in answers, and 404 for anything else (a service that is down)
function fakeGateway(answers: Record<string, unknown>) {
	const calls: string[] = [];
	const fetchFn = async (url: RequestInfo | URL) => {
		const path = String(url).replace(API_URL, '');
		calls.push(path);
		return path in answers ? ok(answers[path]) : new Response('Not found', { status: 404 });
	};
	return { fetchFn, calls };
}

const everything = { '/hong-kong/orders': orders, '/hong-kong/statuses': statuses, '/webshop/products': products };

async function loadWith(answers: Record<string, unknown>) {
	const { fetchFn } = fakeGateway(answers);
	return (await load({ fetch: fetchFn } as unknown as Parameters<typeof load>[0])) as HongKongData;
}

const renderPage = (data: HongKongData) => render(Orders, { props: { data } }).body;

describe('Loading the orders', () => {
	it('asks the gateway for the orders, the statuses and the product names', async () => {
		const gateway = fakeGateway(everything);
		await load({ fetch: gateway.fetchFn } as unknown as Parameters<typeof load>[0]);
		expect(gateway.calls.sort()).toEqual(['/hong-kong/orders', '/hong-kong/statuses', '/webshop/products']);
	});

	it('matches every order with its product name and the delay of its status', async () => {
		const data = await loadWith(everything);
		expect(data.loadFailed).toBe(false);
		expect(data.statuses).toEqual(['Received', 'Processing', 'Out of stock', 'Shipped']);
		expect(data.orders[0]).toMatchObject({ id: 1, gfuOrderId: 100001, product: 'Mug · Large · White', status: 'Received', delayDays: 0 });
		expect(data.orders[2]).toMatchObject({ status: 'Out of stock', delayDays: 5 });
		// The webshop does not know this SKU
		expect(data.orders[3].product).toBeNull();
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
	it('renders the table with every column the issue asks for', async () => {
		const data = await loadWith(everything);
		const html = renderPage(data);
		for (const heading of ['Hong Kong order', 'GIFTS-4-U order', 'SKU', 'Quantity', 'Status']) expect(html).toContain(heading);
		for (const order of data.orders) {
			expect(html).toContain(hongKongNumber(order));
			expect(html).toContain(gfuNumber(order));
		}
		expect(html).toContain('Cushion · Medium · White');
		expect(html).toContain('8,216');
		expect(html).not.toContain('could not be reached');
	});

	it('shows the delay of delayed orders', async () => {
		const html = renderPage(await loadWith(everything));
		expect(html).toContain('+5 days delay');
		expect(html.match(/days delay/g)).toHaveLength(1);
	});

	it('renders the Hong Kong header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Supplier portal');
		expect(html).toContain('page content');
	});
});

describe('Order numbers and filters', () => {
	it('gives the Hong Kong and GIFTS-4-U numbers different prefixes', async () => {
		const [first] = (await loadWith(everything)).orders;
		expect(hongKongNumber(first)).toBe('HKN-1');
		expect(gfuNumber(first)).toBe('PO-100001');
	});

	it('shows only the orders with the chosen status', async () => {
		const data = await loadWith(everything);
		expect(ordersWithStatus(data.orders, 'All')).toHaveLength(data.orders.length);
		for (const status of data.statuses) {
			const shown = ordersWithStatus(data.orders, status);
			expect(shown).toHaveLength(1);
			expect(shown.every((order) => order.status === status)).toBe(true);
		}
	});
});

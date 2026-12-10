// Smoke tests: the page renders without crashing and shows every column, the filters hold, and the orders are
// loaded from the printz-service and their products and customisation from the webshop, through the API gateway.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { API_URL, type ApiPrintzOrder, type WebshopOrderPart } from '#lib/api.ts';
import { PICKED_UP, rowsFor } from '#lib/printz.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import { load, type OrdersData } from './routes/+page.ts';

// What the printz-service sends: an order per GFU order, with its status
const status = (id: number, label: string) => ({ id, label, description: label, delay: 0 });
const printzOrders: ApiPrintzOrder[] = [
	{ id: 1, gfuOrderId: 1, status: status(2, 'Printing') },
	{ id: 2, gfuOrderId: 2, status: status(6, PICKED_UP) },
	// The webshop has no order 9
	{ id: 3, gfuOrderId: 9, status: status(4, 'Delayed') }
];

// What the webshop sends for orders 1 and 2: order 1 has a customised mug and a ready-made shirt
const part = (sku: string, title: string, quantity: number, customizable: boolean, text?: string): WebshopOrderPart => ({
	sku,
	quantity,
	product: { title, customizable },
	orderPartText: text ? { color: 'white', size: 'L', text } : null,
	image: text ? { path: 'images/02lw00.jpg' } : null
});
const webshopOrders: Record<number, WebshopOrderPart[]> = {
	1: [part('02-L-W-00', 'Mug · Large · White', 20000, true, 'Best Boss'), part('03-M-B-01', '"Give Me Chocolate" shirt', 3, false)],
	2: [part('01-S-P-00', 'Teddy bear · Small · Pink', 5, true, 'Best Friends Forever')]
};

type Answers = Record<string, { status?: number; data?: unknown }>;
const everything: Answers = {
	'/printz/orders': { data: printzOrders },
	'/webshop/orders/1': { data: { id: 1, orderParts: webshopOrders[1] } },
	'/webshop/orders/2': { data: { id: 2, orderParts: webshopOrders[2] } }
};

// A fetch that answers like the API gateway, { meta, data }; any other path is a 404
function fakeGateway(answers: Answers) {
	return vi.fn(async (url: string | URL | Request) => {
		const answer = answers[String(url).replace(API_URL, '')];
		if (!answer) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 });
		return new Response(JSON.stringify({ meta: {}, data: answer.data }), { status: answer.status ?? 200 });
	});
}

// Runs the page's load function against a fake gateway; it only uses the event's fetch
const loadWith = (answers: Answers | ReturnType<typeof fakeGateway>) =>
	load({ fetch: typeof answers === 'function' ? answers : fakeGateway(answers) } as unknown as Parameters<typeof load>[0]);
const renderOrders = (data: OrdersData) => render(Orders, { props: { data } }).body;

describe('PRINTZ orders page', () => {
	it('renders the table with every column the issue asks for', async () => {
		const html = renderOrders(await loadWith(everything));
		for (const heading of ['PRINTZ order', 'GFU order', 'SKU', 'Quantity', 'Customisation', 'Status']) {
			expect(html).toContain(heading);
		}
		for (const sku of ['02-L-W-00', '03-M-B-01', '01-S-P-00']) expect(html).toContain(sku);
		expect(html).toContain('20000');
		expect(html).toContain('“Best Boss”');
		expect(html).toContain('White text · Text size: Large');
		expect(html).toContain(`<a href="${API_URL}/webshop/images/02lw00.jpg" target="_blank" rel="noopener noreferrer">02lw00.jpg</a>`);
	});

	it('shows ready-made products too, without customisation', async () => {
		expect(renderOrders(await loadWith(everything))).toContain('No customisation (ready-made)');
	});

	it('still shows an order the webshop does not know, with its status', async () => {
		const html = renderOrders(await loadWith(everything));
		expect(html).toContain('Not found in the webshop');
		expect(html).toContain('Delayed');
	});

	it('renders the PRINTZ header around the page', () => {
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Production portal');
		expect(html).toContain('page content');
	});
});

describe('Backend', () => {
	it('loads the PRINTZ orders and the webshop order of each one through the API gateway', async () => {
		const fetchFn = fakeGateway(everything);
		await loadWith(fetchFn);
		for (const path of ['/printz/orders', '/webshop/orders/1', '/webshop/orders/2', '/webshop/orders/9']) {
			expect(fetchFn).toHaveBeenCalledWith(`${API_URL}${path}`);
		}
	});

	it('gives every product of a GFU order its own row', async () => {
		const { rows } = await loadWith(everything);
		const order1 = rows.filter((row) => row.gfuOrderId === 1);
		expect(order1.map((row) => row.sku)).toEqual(['02-L-W-00', '03-M-B-01']);
		expect(order1.every((row) => row.id === 1 && row.status === 'Printing')).toBe(true);
		expect(rows).toHaveLength(4);
	});

	it('opens the page empty and says so when the printz-service can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const data = await loadWith({ ...everything, '/printz/orders': { status: 502 } });
		expect(data).toMatchObject({ rows: [], loadFailed: true });
		expect(renderOrders(data)).toContain('could not be reached');
	});

	it('still shows the orders, without products, when the webshop can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const data = await loadWith({ '/printz/orders': { data: printzOrders } , '/webshop/orders/1': { status: 502 }, '/webshop/orders/2': { status: 502 } });
		expect(data.productsMissing).toBe(true);
		expect(data.rows.map((row) => row.status)).toEqual(['Printing', PICKED_UP, 'Delayed']);
		expect(data.rows.every((row) => row.sku === null)).toBe(true);
		expect(renderOrders(data)).toContain('products and customisations are not shown');
	});
});

describe('Filters', () => {
	it('filters on where the product is, with every product in exactly one place', async () => {
		const { rows } = await loadWith(everything);
		expect(rowsFor(rows, 'all')).toHaveLength(rows.length);
		expect(rowsFor(rows, 'picked-up').map((row) => row.sku)).toEqual(['01-S-P-00']);
		expect(rowsFor(rows, 'at-printz').length + rowsFor(rows, 'picked-up').length).toBe(rows.length);
		expect(rowsFor(rows, 'customised').map((row) => row.sku)).toEqual(['02-L-W-00', '01-S-P-00']);
	});
});

// Smoke tests: both pages render without crashing and show their tables, the filters pick the right rows,
// and the data is loaded from the warehouse-service (and the product names from the webshop) through the API gateway.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

// The layout reads the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import {
	API_URL,
	changeStatus,
	confirmReception,
	type PurchaseOrder,
	type StockLevel,
	type WarehouseOrder,
	type WarehouseStatus
} from '#lib/api.ts';
import { belowReorderPoint, canHaveStatus, ordersWithStatus, stockStatus } from '#lib/warehouse.ts';
import Layout from './routes/+layout.svelte';
import Orders from './routes/+page.svelte';
import { load as loadOrders, type OrdersData } from './routes/+page.ts';
import Stock from './routes/stock/+page.svelte';
import { load as loadStock, type StockData } from './routes/stock/+page.ts';
import PurchaseOrders from './routes/purchase-orders/+page.svelte';
import { load as loadPurchaseOrders, type PurchaseOrdersData } from './routes/purchase-orders/+page.ts';

// What the warehouse-service and the webshop-service send (their seed data)
const statuses: WarehouseStatus[] = [
	{ id: 1, label: 'Received', description: 'Order received', delay: 0 },
	{ id: 4, label: 'Picking', description: 'Order is being picked', delay: 0 },
	{ id: 5, label: 'Packed', description: 'Order has been packed', delay: 2 },
	{ id: 6, label: 'Ready for pickup', description: 'Order is now waiting for DHL pickup', delay: 0 }
];
const orders: WarehouseOrder[] = [
	{ id: 1, parts: [{ id: 1, sku: '02-L-W-00', quantity: 20000, inStock: true }], status: statuses[3] },
	{ id: 2, parts: [{ id: 2, sku: '03-M-B-00', quantity: 1, inStock: true }], status: statuses[1] },
	{ id: 3, parts: [{ id: 3, sku: '01-S-P-00', quantity: 5, inStock: true }], status: statuses[2] }
];
const stock: StockLevel[] = [
	{ sku: '01-S-P-00', quantity: 25000, threshold: 10000 },
	{ sku: '02-L-W-01', quantity: 0, threshold: 8216 },
	{ sku: '03-M-B-01', quantity: 62, threshold: 3340 },
	{ sku: 'NO-THRESHOLD', quantity: 4, threshold: null }
];
const products = [
	{ sku: '02-L-W-00', title: 'Mug · Large · White' },
	{ sku: '03-M-B-00', title: 'Shirt · Medium · Black' },
	{ sku: '01-S-P-00', title: 'Teddy bear · Small · Pink' },
	{ sku: '02-L-W-01', title: '"Best Boss" mug' }
];

// What the Control Tower sends: one DHL delivered, one already received
const purchaseOrders: PurchaseOrder[] = [
	{ id: 1, sku: '02-L-W-01', quantity: 8216, orderId: null, sent: true, status: 'Received', expectedArrival: '2026-12-08T13:00:00+01:00' },
	{ id: 2, sku: '03-M-B-01', quantity: 3340, orderId: 114, sent: true, status: 'Delivered', expectedArrival: '2026-12-20T13:00:00+01:00' }
];

type Answers = Record<string, { status?: number; data?: unknown }>;
const everything: Answers = {
	'/warehouse/orders': { data: orders },
	'/warehouse/statuses': { data: statuses },
	'/warehouse/stock': { data: stock },
	'/webshop/products': { data: products },
	'/control-tower/purchase-orders': { data: purchaseOrders }
};

// A fetch that answers like the API gateway, { meta, data }, for the given paths
function fakeGateway(answers: Answers) {
	return vi.fn(async (url: string | URL | Request) => {
		const answer = answers[String(url).replace(API_URL, '')];
		if (!answer) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 });
		return new Response(JSON.stringify({ meta: {}, data: answer.data }), { status: answer.status ?? 200 });
	});
}

// Runs a page's load function against a fake gateway; the load functions only use the event's fetch
const loadWith = <E, T>(load: (event: E) => Promise<T>, answers: Answers | ReturnType<typeof fakeGateway>) =>
	load({ fetch: typeof answers === 'function' ? answers : fakeGateway(answers) } as unknown as E);

const renderOrders = (data: OrdersData) => render(Orders, { props: { data } }).body;
const renderStock = (data: StockData) => render(Stock, { props: { data } }).body;

describe('Warehouse pages', () => {
	it('renders the orders table with order numbers, SKUs, products, quantities and statuses', async () => {
		const html = renderOrders(await loadWith(loadOrders, everything));
		for (const heading of ['Order', 'SKU', 'Product', 'Quantity', 'Status']) expect(html).toContain(heading);
		for (const order of orders) expect(html).toContain(order.parts[0].sku);
		expect(html).toContain('20000');
		expect(html).toContain('Mug · Large · White');
		expect(html).toContain('Picking');
		// A status with a delay shows it
		expect(html).toContain('+2 days delay');
		// One chip per status from the backend, with its count
		expect(html).toContain('Ready for pickup · 1');
		expect(html).toContain('All · 3');
	});

	it('renders the stock table with the quantity in stock per SKU', async () => {
		const html = renderStock(await loadWith(loadStock, everything));
		for (const item of stock) expect(html).toContain(item.sku);
		expect(html).toContain('In stock');
		expect(html).toContain('Out of stock');
		expect(html).toContain('"Best Boss" mug');
		expect(html).toContain('Below reorder point · 2');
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

describe('Backend', () => {
	it('asks the warehouse-service and the webshop through the API gateway', async () => {
		const fetchFn = fakeGateway(everything);
		await loadWith(loadOrders, fetchFn);
		for (const path of ['/warehouse/orders', '/warehouse/statuses', '/webshop/products']) {
			expect(fetchFn).toHaveBeenCalledWith(`${API_URL}${path}`);
		}
	});

	it('opens the pages empty and says so when the warehouse can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const down = { ...everything, '/warehouse/orders': { status: 502 }, '/warehouse/stock': { status: 502 } };

		const ordersData = await loadWith(loadOrders, down);
		expect(ordersData).toMatchObject({ orders: [], loadFailed: true });
		expect(renderOrders(ordersData)).toContain('could not be reached');

		const stockData = await loadWith(loadStock, down);
		expect(stockData).toMatchObject({ stock: [], loadFailed: true });
		expect(renderStock(stockData)).toContain('could not be reached');
	});

	it('still shows the orders and stock, without product names, when the webshop can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const noWebshop = { ...everything, '/webshop/products': { status: 502 } };

		const ordersData = await loadWith(loadOrders, noWebshop);
		expect(ordersData.orders).toHaveLength(3);
		expect(ordersData.orders.every((order) => order.product === null)).toBe(true);
		expect(renderOrders(ordersData)).toContain('product names are not shown');

		const stockData = await loadWith(loadStock, noWebshop);
		expect(stockData.stock).toHaveLength(4);
		expect(renderStock(stockData)).toContain('product names are not shown');
	});
});

describe('Order parts', () => {
	it('shows one row per part for an order with several products', async () => {
		const twoParts: WarehouseOrder = {
			id: 4,
			parts: [
				{ id: 4, sku: '02-L-W-00', quantity: 2, inStock: true },
				{ id: 5, sku: '03-M-B-00', quantity: 3, inStock: true }
			],
			status: statuses[0]
		};
		const data = await loadWith(loadOrders, { ...everything, '/warehouse/orders': { data: [twoParts] } });
		expect(data.orders.map((row) => [row.id, row.partId, row.sku, row.quantity])).toEqual([
			[4, 4, '02-L-W-00', 2],
			[4, 5, '03-M-B-00', 3]
		]);
		const html = renderOrders(data);
		expect(html).toContain('Mug · Large · White');
		expect(html).toContain('Shirt · Medium · Black');
	});
});

describe('An order that waits for stock', () => {
	// 20 mugs in stock, and shirts that still have to come from Hong Kong
	const waiting: WarehouseOrder = {
		id: 114,
		parts: [
			{ id: 120, sku: '02-L-W-00', quantity: 2, inStock: true },
			{ id: 121, sku: '03-M-B-00', quantity: 200, inStock: false }
		],
		status: statuses[0]
	};
	const load = () =>
		loadWith(loadOrders, { ...everything, '/warehouse/orders': { data: [waiting] }, '/warehouse/statuses': { data: [...statuses, { id: 7, label: 'Delayed', description: '', delay: 2 }] } });

	it('says so at the product it waits for', async () => {
		const html = renderOrders(await load());
		expect(html.match(/Waiting for stock/g)).toHaveLength(1);
		expect(html.indexOf('Waiting for stock')).toBeGreaterThan(html.indexOf('Shirt · Medium · Black'));
		// The orders of the seed have everything in stock
		expect(renderOrders(await loadWith(loadOrders, everything))).not.toContain('Waiting for stock');
	});

	it('can only be delayed, not picked, packed or shipped', async () => {
		const { orders: rows } = await load();
		for (const row of rows) {
			expect(['Received', 'Picking', 'Packed', 'Ready for pickup', 'Delayed'].filter((status) => canHaveStatus(row, status))).toEqual([
				'Received',
				'Delayed'
			]);
		}
		const { orders: inStock } = await loadWith(loadOrders, everything);
		expect(canHaveStatus(inStock[0], 'Picking')).toBe(true);
	});
});

describe('Changing a status', () => {
	it('shows a status dropdown for every order with the current status chosen', async () => {
		const html = renderOrders(await loadWith(loadOrders, everything));
		expect(html).toContain('Change status');
		expect(html).toContain('aria-label="Status of order 1"');
		for (const status of statuses) expect(html).toContain(`<option value="${status.id}"`);
	});

	it('sends the new status to the gateway', async () => {
		const sent: { url: string; body: string }[] = [];
		vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
			sent.push({ url: url, body: String(options.body) });
			return new Response(JSON.stringify({ meta: {}, data: {} }), { status: 200 });
		});
		await changeStatus(2, 6);
		vi.unstubAllGlobals();
		expect(sent).toEqual([{ url: `${API_URL}/warehouse/orders/2/status`, body: '{"statusId":6}' }]);
	});
});

describe('Filters', () => {
	it('shows only the orders with the chosen status', async () => {
		const { orders: rows } = await loadWith(loadOrders, everything);
		expect(ordersWithStatus(rows, 'All')).toHaveLength(rows.length);
		const picking = ordersWithStatus(rows, 'Picking');
		expect(picking.map((order) => order.id)).toEqual([2]);
	});

	it('gives the right stock status and lists the SKUs below their reorder point', async () => {
		const item = (quantity: number, threshold: number | null) => ({ sku: 'A', product: null, quantity, threshold });
		expect(stockStatus(item(0, 10))).toBe('Out of stock');
		expect(stockStatus(item(5, 10))).toBe('Low stock');
		expect(stockStatus(item(50, 10))).toBe('OK');
		// Without a reorder point it is only out of stock at 0
		expect(stockStatus(item(4, null))).toBe('OK');
		expect(stockStatus(item(0, null))).toBe('Out of stock');

		const { stock: items } = await loadWith(loadStock, everything);
		expect(belowReorderPoint(items).map((i) => i.sku)).toEqual(['02-L-W-01', '03-M-B-01']);
	});
});

describe('Purchase orders', () => {
	const renderPurchaseOrders = (data: PurchaseOrdersData) => render(PurchaseOrders, { props: { data } }).body;

	it('loads the purchase orders from the Control Tower, newest first', async () => {
		const fetchFn = fakeGateway(everything);
		const data = await loadWith(loadPurchaseOrders, fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/control-tower/purchase-orders`);
		expect(data.purchaseOrders.map((po) => po.id)).toEqual([2, 1]);
		expect(data.purchaseOrders[1].product).toBe('"Best Boss" mug');
	});

	it('shows a confirm button only for the purchase orders that are not received yet', async () => {
		const html = renderPurchaseOrders(await loadWith(loadPurchaseOrders, everything));
		expect(html).toContain('PO-2');
		expect(html).toContain('20 Dec 2026');
		expect(html.match(/Confirm reception/g)).toHaveLength(1);
		// What each of them is for
		expect(html).toContain('<td>114</td>');
		expect(html).toContain('<td>Stock</td>');
	});

	it('has no confirm button before DHL delivered it', async () => {
		for (const status of ['Confirmed', 'Ready for pickup', 'In transit', 'Stuck in customs']) {
			const onItsWay = [{ ...purchaseOrders[1], status }];
			const html = renderPurchaseOrders(await loadWith(loadPurchaseOrders, { ...everything, '/control-tower/purchase-orders': { data: onItsWay } }));
			expect(html).not.toContain('Confirm reception');
			expect(html).toContain('Not here yet');
		}
	});

	it('says so when the Control Tower can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const data = await loadWith(loadPurchaseOrders, { ...everything, '/control-tower/purchase-orders': { status: 502 } });
		expect(data).toMatchObject({ purchaseOrders: [], loadFailed: true });
		expect(renderPurchaseOrders(data)).toContain('could not be reached');
	});

	it('sends the reception to the warehouse through the gateway', async () => {
		const sent: { url: string; method?: string }[] = [];
		vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
			sent.push({ url: url, method: options.method });
			return new Response(JSON.stringify({ meta: {}, data: {} }), { status: 200 });
		});
		await confirmReception(2);
		vi.unstubAllGlobals();
		expect(sent).toEqual([{ url: `${API_URL}/warehouse/purchase-orders/2/receive`, method: 'POST' }]);
	});
});
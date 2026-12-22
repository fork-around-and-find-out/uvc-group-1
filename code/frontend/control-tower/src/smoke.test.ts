// Smoke tests: every page renders without crashing and shows the main parts from the prototype,
// with the orders, tasks and status changes the control-tower-service sends.
import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The pages read the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import {
	API_URL,
	setStockThreshold,
	type ApiDhlShipment,
	type ApiPrintzOrder,
	type ApiStockItem,
	type ControlTowerData,
	type WebshopData
} from '#lib/api.ts';
import { lowStock, parseThreshold, stockLevelStatus } from '#lib/stock.ts';
import { load as loadStock, type StockPageData } from './routes/stock/+page.ts';
import { controlTower, keepRefreshing, loadControlTower, REFRESH_MS, resolveTask, showData } from '#lib/controlTower.svelte.ts';
import { formatParcel } from '#lib/sampleData.ts';
import { loaded } from './purchaseOrders.fixtures.ts';
import { loaded as salesTrends } from './salesTrends.fixtures.ts';
import Layout from './routes/+layout.svelte';
import Dashboard from './routes/+page.svelte';
import Orders from './routes/orders/+page.svelte';
import Tasks from './routes/tasks/+page.svelte';
import Stock from './routes/stock/+page.svelte';
import Inbound from './routes/stock/inbound/+page.svelte';
import OrganisationsLayout from './routes/organisations/+layout.svelte';
import HongKong from './routes/organisations/hong-kong/+page.svelte';
import Printz from './routes/organisations/printz/+page.svelte';
import Dhl from './routes/organisations/dhl/+page.svelte';

// What the control-tower-service sends (its seed data), on 9 Dec 2026 at noon
const NOW = new Date('2026-12-09T12:00:00Z');
const backendData: ControlTowerData = {
	organizations: [
		{ id: 1, name: 'Hong Kong' },
		{ id: 2, name: 'Warehouse' },
		{ id: 3, name: 'Webshop' },
		{ id: 4, name: 'DHL' },
		{ id: 5, name: 'PRINTZ' }
	],
	orders: [
		{ id: 1, customer: 1, currentOwner: 2, status: 'PICKING', estimatedDeliveryTime: '2026-12-11T12:00:00.000Z' },
		// Two days past its delivery time
		{ id: 2, customer: 3, currentOwner: 4, status: 'IN_TRANSIT', estimatedDeliveryTime: '2026-12-07T12:00:00.000Z' },
		{ id: 3, customer: 4, currentOwner: 1, status: 'IN_PRODUCTION', estimatedDeliveryTime: '2026-12-19T12:00:00.000Z' },
		// Delivered, so never late
		{ id: 4, customer: 2, currentOwner: 4, status: 'DELIVERED', estimatedDeliveryTime: '2026-12-08T12:00:00.000Z' },
		{ id: 5, customer: 5, currentOwner: 5, status: 'PRINTING', estimatedDeliveryTime: '2026-12-13T12:00:00.000Z' }
	],
	tasks: [
		{ id: 1, orderId: 1, description: 'Pick items from aisle 4', action: 'PICK' },
		{ id: 2, orderId: 2, description: 'Deliver to customer address', action: 'DELIVER' },
		{ id: 3, orderId: 3, description: 'Produce items at Hong Kong facility', action: 'PRODUCE' },
		{ id: 4, orderId: 5, description: 'Print custom design on items', action: 'PRINT' }
	],
	statusChanges: [
		{ id: 1, orderId: 2, author: 3, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: '2026-12-07T08:00:00.000Z' },
		{ id: 2, orderId: 2, author: 4, lastStatus: 'PICKING', newStatus: 'IN_TRANSIT', changedAt: '2026-12-09T08:38:00.000Z' }
	]
};

// What the webshop-service sends (its seed data): the customers, and orders 1-3 with their products
const webshopData: WebshopData = {
	customers: [
		{ id: 1, username: 'Lukas', email: 'studentlukas@hz.nl', phone: '+310613371337', type: 'B2B' },
		{ id: 2, username: 'Tyrone', email: 'studenttyrone@hz.nl', phone: '+310613371337', type: 'B2C' },
		{ id: 3, username: 'Andrei', email: 'studentandrei@hz.nl', phone: '+310613371337', type: 'B2C' },
		{ id: 4, username: 'Darina', email: 'studentdarina@hz.nl', phone: '+310613371337', type: 'B2C' },
		{ id: 5, username: 'Ula', email: 'studentula@hz.nl', phone: '+310613371337', type: 'B2C' }
	],
	orders: [
		{ id: 1, customerId: 1, orderParts: [{ sku: '02-L-W-00', quantity: 20000, product: { title: 'Mug · Large · White' } }] },
		{ id: 2, customerId: 3, orderParts: [{ sku: '03-M-B-00', quantity: 1, product: { title: 'Shirt · Medium · Black' } }] },
		{ id: 3, customerId: 4, orderParts: [{ sku: '01-S-P-00', quantity: 5, product: { title: 'Teddy bear · Small · Pink' } }] }
	]
};

// A fetch that answers like the API gateway, { meta, data }, for the given paths (e.g. /control-tower/orders)
function fakeGateway(answers: Record<string, { status?: number; data?: unknown }>) {
	return vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
		const answer = answers[String(url).replace(API_URL, '')];
		if (!answer) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 });
		return new Response(JSON.stringify({ meta: {}, data: answer.data }), { status: answer.status ?? 200 });
	});
}

const controlTowerAnswers = {
	'/control-tower/organizations': { data: backendData.organizations },
	'/control-tower/orders': { data: backendData.orders },
	'/control-tower/tasks': { data: backendData.tasks },
	'/control-tower/status-changes': { data: backendData.statusChanges },
	'/control-tower/delays': { data: [] }
};

// What the dhl-service sends: a shipment on each route; order 99 is not in the Control Tower
const dhlShipments: ApiDhlShipment[] = [
	{ id: 1, gfuOrderId: 2, route: 'PRINTZ - customer', orderStatus: { id: 3, label: 'shipped' }, expectedDeliveryDate: '2026-12-11T09:00:00.000Z' },
	{ id: 2, gfuOrderId: 3, route: 'Hong Kong - warehouse', orderStatus: { id: 2, label: 'processing' }, expectedDeliveryDate: '2026-12-23T09:00:00.000Z' },
	// Not collected yet, so DHL has no date
	{ id: 3, gfuOrderId: 99, route: 'warehouse - PRINTZ', orderStatus: { id: 1, label: 'received' }, expectedDeliveryDate: null }
];

// What the printz-service sends: one production order per webshop order; order 99 is not in the Control Tower
const printzOrders: ApiPrintzOrder[] = [
	{ id: 1, gfuOrderId: 1, sku: '02-L-W-00', status: { id: 3, label: 'Delayed' } },
	{ id: 2, gfuOrderId: 3, sku: '01-S-P-00', status: { id: 2, label: 'In Production' } },
	{ id: 7, gfuOrderId: 99, sku: '03-M-B-00', status: { id: 1, label: 'Received' } }
];

// What the control-tower-service passes on from the warehouse: one product out of stock, one low, one with enough
const warehouseStock: ApiStockItem[] = [
	{ sku: '02-L-W-00', quantity: 40000, threshold: 10000 },
	{ sku: '03-M-B-01', quantity: 62, threshold: 3340 },
	{ sku: '06-M-W-00', quantity: 0, threshold: 7140 }
];

const showBackendData = (stock: ApiStockItem[] | null = warehouseStock) =>
	showData(
		structuredClone(backendData),
		structuredClone(webshopData),
		structuredClone(dhlShipments),
		structuredClone(printzOrders),
		structuredClone(stock),
		NOW
	);

// Every test starts with the data from the backend, so a resolved task comes back
beforeEach(() => {
	showBackendData();
	controlTower.taskError = null;
});

// Any page component, whatever props it takes
type Page = Component<never>;

// These pages get their purchase orders from their load function, the dashboard also its sales trends
const pagesWithData = new Set<Page>([Dashboard, HongKong, Inbound, Dhl]);
// On the route from Hong Kong a shipment's number is a purchase order's: this is the one DHL's shipment 2 brings, for customer order 3
const shipped = { ...loaded.purchaseOrders[0], id: 3, orderId: 3, expectedArrival: null };

// Opens a page at the given URL and returns its HTML
function renderAt(path: string, pageComponent: Page) {
	page.url = new URL(path, 'http://localhost');
	const purchaseOrders = pageComponent === Dhl ? [shipped] : loaded.purchaseOrders;
	const props = pagesWithData.has(pageComponent) ? { data: { ...loaded, purchaseOrders, salesTrends, parcels: {} }, params: {} } : {};
	return render(pageComponent as Component<Record<string, unknown>>, { props }).body;
}

const pageContent = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));

// URL, page, and some text that must be on it
const pages: [string, Page, string[]][] = [
	['/', Dashboard, ['Dashboard', 'Late purchase orders', 'Sales trends', 'Orders by status', 'Stock watch', 'Stock running low', '03-M-B-01', 'Order #2 moved to in transit']],
	['/orders', Orders, ['All orders', '#1', 'Lukas', '02-L-W-00', '20000 × Mug · Large · White', 'Warehouse']],
	['/tasks', Tasks, ['Tasks &amp; exceptions', 'Open tasks (B2B first)', 'Pick items from aisle 4', 'Lukas · B2B']],
	['/stock/inbound', Inbound, ['Purchase orders on the way', 'PO-100001', '#114']],
	['/organisations/hong-kong', HongKong, ['Purchase orders', 'PO-100002', 'Problems', 'Hong Kong operations']],
	['/organisations/printz', Printz, ['Production orders', 'PRINTZ order 2', 'In production', 'Delayed']],
	['/organisations/dhl', Dhl, ['Shipments', 'Hong Kong → Warehouse', 'Expected delivery', 'International']]
];

describe('Control Tower pages', () => {
	it.each(pages)('renders %s', (path, pageComponent, mustContain) => {
		const html = renderAt(path, pageComponent);
		for (const text of mustContain) expect(html).toContain(text);
	});

	it('filters the orders with the search from the header', () => {
		const html = renderAt('/orders?q=printz', Orders);
		expect(html).toContain('Results for');
		expect(html).toContain('Ula');
		expect(html).not.toContain('Andrei');
		// The search also looks in the SKUs and products from the webshop
		expect(renderAt('/orders?q=teddy', Orders)).toContain('Darina');
		expect(renderAt('/orders?q=03-M-B', Orders)).toContain('Andrei');
	});

	it('shows the customer details and products from the webshop on the orders page', () => {
		const html = renderAt('/orders', Orders);
		expect(html).toContain('SKU');
		expect(html).toContain('mailto:studentlukas@hz.nl');
		expect(html).toContain('B2B');
		// Order 5 has no webshop order, so no products
		expect(html).toContain('–');
	});

	it('filters the orders on B2B and B2C customers', () => {
		const html = renderAt('/orders', Orders);
		expect(html).toContain('B2C');
		const b2b = controlTower.orders.filter((order) => order.customer?.type === 'B2B');
		expect(b2b.map((order) => order.id)).toEqual([1]);
	});

	it('shows how many orders are at each step of the supply chain', () => {
		const html = renderAt('/', Dashboard);
		// Orders 1 to 5: one at the warehouse, one at PRINTZ, one delivered, the others at DHL and Hong Kong
		for (const [name, count] of [['Customers', 5], ['Webshop', 0], ['Warehouse', 1], ['PRINTZ', 1], ['Delivered', 1]]) {
			expect(html).toMatch(new RegExp(`node-name">${name}<.*?node-count">${count} `, 's'));
		}
	});

	it('opens the orders and the DHL shipments on the filter of the supply chain overview', () => {
		expect(renderAt('/orders?status=Delivered', Orders)).toContain('Showing 1 of 5 orders');
		const dhl = renderAt(`/organisations/dhl?route=${encodeURIComponent('Warehouse → PRINTZ')}`, Dhl);
		expect(dhl).toContain('Shipments · Warehouse → PRINTZ');
		expect(dhl).toContain('1 records');
	});

	it('shows the current owner, the status and how late an order is', () => {
		const html = renderAt('/orders', Orders);
		expect(html).toContain('Current owner');
		expect(html).toContain('In transit');
		expect(html).toContain('Projected 2 days late');
		// Delivered orders are never late, even past their delivery time
		expect(html.match(/days? late/g)).toHaveLength(1);
		// Owners with an organisation page link to it
		expect(html).toContain('href="/organisations/dhl"');
	});

	it('lists B2B tasks first, then the tasks of late orders', () => {
		expect(controlTower.tasks.map((task) => task.description)).toEqual([
			'Pick items from aisle 4', // Lukas, B2B
			'Deliver to customer address', // late
			'Produce items at Hong Kong facility',
			'Print custom design on items'
		]);
		const html = renderAt('/tasks', Tasks);
		expect(html.indexOf('B2B')).toBeLessThan(html.indexOf('B2C'));
	});

	it('shows the red "Late" pill for an overdue order and "Projected late" for one that is not overdue yet (#268)', () => {
		const late = '<span class="pill danger">Late</span>';
		const projected = '<span class="pill warning">Projected late</span>';
		const task = controlTower.tasks.find((t) => t.orderId === 2)!;

		// Order 2 is past its expected delivery and not delivered; DHL has it
		expect(task.orderOverdue).toBe(true);
		for (const html of [renderAt('/tasks', Tasks), renderAt('/organisations/dhl', Dhl)]) {
			expect(html).toContain(late);
			expect(html).not.toContain(projected);
		}

		task.orderOverdue = false;
		for (const html of [renderAt('/tasks', Tasks), renderAt('/organisations/dhl', Dhl)]) {
			expect(html).toContain(projected);
			expect(html).not.toContain(late);
		}
	});

	it("shows the status of each task's order", () => {
		expect(controlTower.tasks.find((task) => task.orderId === 2)?.status).toBe('In transit');
		const html = renderAt('/tasks', Tasks);
		expect(html).toContain('<th>Status</th>');
		expect(html).toContain('In transit');
	});

	it("shows an organisation's tasks in its Problems box", () => {
		const html = renderAt('/organisations/printz', Printz);
		expect(html).toContain('Print custom design on items');
		expect(html).not.toContain('Deliver to customer address');
	});

	it('lists the DHL shipments on all three routes with their order, status, delivery date and international flag', () => {
		expect(controlTower.shipments).toEqual([
			{ id: 2, orderId: 3, route: 'Hong Kong → Warehouse', status: 'Processing', expectedDelivery: '2026-12-23T09:00:00.000Z', international: true },
			{ id: 3, orderId: 99, route: 'Warehouse → PRINTZ', status: 'Received', expectedDelivery: null, international: false },
			{ id: 1, orderId: 2, route: 'PRINTZ → Customer', status: 'Shipped', expectedDelivery: '2026-12-07T12:00:00.000Z', international: false }
		]);
		const html = renderAt('/organisations/dhl', Dhl);
		for (const text of ['#3', '#99', '#2', 'Warehouse → PRINTZ', 'PRINTZ → Customer', 'Shipped', '23 Dec 2026', 'Not known', 'Yes', 'No']) {
			expect(html).toContain(text);
		}
	});

	it("shows DHL's own date on the way to PRINTZ, and the date of the order only on the way to the customer", () => {
		// Both for order 2, which the Control Tower expects at the customer on 7 Dec
		const toPrintz = { ...dhlShipments[0], id: 4, route: 'warehouse - PRINTZ', expectedDeliveryDate: '2026-12-05T09:00:00.000Z' };
		// An order the Control Tower doesn't have: then DHL's date is the only one
		const unknown = { ...dhlShipments[0], id: 5, gfuOrderId: 99 };
		showData(backendData, webshopData, [toPrintz, dhlShipments[0], unknown], printzOrders, warehouseStock, NOW);
		expect(controlTower.shipments.map(({ id, expectedDelivery }) => [id, expectedDelivery])).toEqual([
			[4, '2026-12-05T09:00:00.000Z'],
			[1, '2026-12-07T12:00:00.000Z'],
			[5, '2026-12-11T09:00:00.000Z']
		]);
	});

	it('lists the production orders of PRINTZ with the products of their webshop order', () => {
		expect(controlTower.productionOrders[1]).toEqual({
			id: 2,
			orderId: 3,
			sku: '01-S-P-00',
			items: [{ sku: '01-S-P-00', product: 'Teddy bear · Small · Pink', quantity: 5 }],
			status: 'In production',
			expectedDelivery: '2026-12-19T12:00:00.000Z'
		});
		const html = renderAt('/organisations/printz', Printz);
		for (const text of ['#1', '20000 × Mug · Large · White', '#3', '5 × Teddy bear · Small · Pink', '19 Dec 2026']) {
			expect(html).toContain(text);
		}
		// Order 99 is in neither the webshop nor the Control Tower: only what PRINTZ knows
		for (const text of ['#99', '03-M-B-00', 'Not known']) expect(html).toContain(text);
		// Nothing from the prototype's sample data any more
		expect(html).not.toContain('PRZ-');
	});

	it('counts open, late and delivered orders on the Dashboard', () => {
		const html = renderAt('/', Dashboard);
		expect(html).toContain('4 open orders');
		expect(html).toContain('View all 4 →');
	});

	it('counts an order as delivered once the customer confirmed it arrived, not when the warehouse or PRINTZ received it', () => {
		// All three are 'received' and past their delivery time; only the Webshop (3) says it for the customer
		const received = (id: number, currentOwner: number, status: string) =>
			({ id, customer: 2, currentOwner, status, estimatedDeliveryTime: '2026-12-08T12:00:00.000Z' });
		const orders = [received(11, 3, 'received'), received(12, 2, 'Received'), received(13, 5, 'Received')];
		showData({ ...backendData, orders }, webshopData, dhlShipments, printzOrders, warehouseStock, NOW);

		expect(controlTower.orders.map(({ id, delivered, daysLate }) => [id, delivered, daysLate])).toEqual([
			[11, true, 0],
			[12, false, 1],
			[13, false, 1]
		]);
		expect(renderAt('/', Dashboard)).toContain('2 open orders');
	});

	it('counts an order the customer returns or reported an issue with as delivered, not as late (#247)', () => {
		// Both are past their delivery time; the customer has them, so they are done for the Control Tower
		const withCustomer = (id: number, status: string) =>
			({ id, customer: 2, currentOwner: 3, status, estimatedDeliveryTime: '2026-12-08T12:00:00.000Z' });
		const orders = [withCustomer(21, 'return requested'), withCustomer(22, 'issue reported')];
		showData({ ...backendData, orders }, webshopData, dhlShipments, printzOrders, warehouseStock, NOW);

		expect(controlTower.orders.map(({ id, delivered, daysLate }) => [id, delivered, daysLate])).toEqual([
			[21, true, 0],
			[22, true, 0]
		]);
	});

	it('only says what the status was when that tells something', () => {
		const change = (id: number, author: number, lastStatus: string, newStatus: string) =>
			({ id, orderId: 2, author, lastStatus, newStatus, changedAt: `2026-12-09T0${id}:00:00.000Z` });
		const statusChanges = [
			change(1, 4, 'NONE', 'picked up'),
			change(2, 4, 'picked up', 'in transit'),
			change(3, 5, 'Received', 'Received')
		];
		showData({ ...backendData, statusChanges }, webshopData, dhlShipments, printzOrders, warehouseStock, NOW);

		expect(controlTower.updates.map((update) => update.lastStatus)).toEqual([null, 'Picked up', null]);
		const html = renderAt('/', Dashboard);
		expect(html).toContain('DHL · was picked up');
		expect(html).not.toContain('was none');
		expect(html).not.toContain('was received');
	});
});

describe('Backend', () => {
	it('loads the control tower data and the webshop customers and orders through the API gateway', async () => {
		const fetchFn = fakeGateway({
			...controlTowerAnswers,
			'/control-tower/tasks': { data: backendData.tasks.slice(0, 1) },
			'/webshop/customers': { data: webshopData.customers },
			'/webshop/orders': { data: webshopData.orders },
			'/dhl/orders': { data: dhlShipments },
			'/printz/orders': { data: printzOrders },
			'/control-tower/stock': { data: warehouseStock }
		});
		await loadControlTower(fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/control-tower/orders`);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/webshop/orders`);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/dhl/orders`);
		expect(controlTower.shipments).toHaveLength(3);
		expect(controlTower.shipmentsFailed).toBe(false);
		expect(controlTower.productionOrders).toHaveLength(3);
		expect(controlTower.productionOrdersFailed).toBe(false);
		expect(controlTower.stock).toEqual(warehouseStock);
		expect(controlTower.stockFailed).toBe(false);
		expect(controlTower.status).toBe('ready');
		expect(controlTower.error).toBeNull();
		expect(controlTower.orders).toHaveLength(5);
		expect(controlTower.orders.find((order) => order.id === 2)?.customer?.name).toBe('Andrei');
		expect(controlTower.tasks).toHaveLength(1);
		expect(controlTower.updates[0].newStatus).toBe('In transit');
	});

	it('still shows the orders and tasks, without customers and products, when the webshop can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await loadControlTower(fakeGateway({ ...controlTowerAnswers, '/webshop/customers': { status: 502 } }));
		expect(controlTower.status).toBe('ready');
		expect(controlTower.orders).toHaveLength(5);
		expect(controlTower.orders.every((order) => order.customer === null && order.items.length === 0)).toBe(true);
		expect(controlTower.error).toContain('webshop could not be reached');
		expect(renderAt('/orders', Orders)).toContain('Customer #3');
	});

	it('still shows the other pages, and says so on the DHL page, when DHL can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await loadControlTower(fakeGateway({ ...controlTowerAnswers, '/dhl/orders': { status: 502 } }));
		expect(controlTower.status).toBe('ready');
		expect(controlTower.orders).toHaveLength(5);
		expect(controlTower.shipments).toHaveLength(0);
		expect(renderAt('/organisations/dhl', Dhl)).toContain('DHL could not be reached');
	});

	it('still shows the other pages, and says so, when PRINTZ or the warehouse can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await loadControlTower(fakeGateway({ ...controlTowerAnswers, '/printz/orders': { status: 502 }, '/control-tower/stock': { status: 502 } }));
		expect(controlTower.status).toBe('ready');
		expect(controlTower.orders).toHaveLength(5);
		expect(renderAt('/organisations/printz', Printz)).toContain('PRINTZ could not be reached');
		const dashboard = renderAt('/', Dashboard);
		expect(dashboard).toContain('The stock could not be loaded.');
		expect(dashboard).not.toContain('Stock running low');
	});

	it('still opens the pages, empty, and says so when the backend can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await loadControlTower(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
		expect(controlTower.status).toBe('failed');
		expect(controlTower.orders).toHaveLength(0);
		page.url = new URL('http://localhost/orders');
		expect(render(Layout, { props: { children: pageContent } }).body).toContain('could not be reached');
		expect(renderAt('/orders', Orders)).toContain('No orders match this filter.');
		expect(renderAt('/', Dashboard)).toContain('The stock could not be loaded.');
	});

	it('deletes a resolved task in the backend and removes it from every page', async () => {
		const fetchFn = fakeGateway({ '/control-tower/tasks/4': { data: backendData.tasks[3] } });
		expect(renderAt('/organisations/printz', Printz)).toContain('Print custom design on items');

		await resolveTask(4, fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/control-tower/tasks/4`, { method: 'DELETE' });
		expect(renderAt('/tasks', Tasks)).not.toContain('Print custom design on items');
		expect(renderAt('/tasks', Tasks)).toContain('All · 3');
		expect(renderAt('/', Dashboard)).toContain('View all 3 →');
		expect(renderAt('/organisations/printz', Printz)).not.toContain('Print custom design on items');
	});

	it('keeps a task that the backend could not resolve', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await resolveTask(4, fakeGateway({ '/control-tower/tasks/4': { status: 500 } }));
		expect(controlTower.tasks).toHaveLength(4);
		expect(controlTower.taskError).toContain('could not be resolved');
		page.url = new URL('http://localhost/tasks');
		expect(render(Layout, { props: { children: pageContent } }).body).toContain('could not be resolved');
	});
});

describe('Keeping every page up to date', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	// How often the orders were asked for
	const requestsFor = (fetchFn: ReturnType<typeof fakeGateway>) =>
		fetchFn.mock.calls.filter(([url]) => String(url).endsWith('/control-tower/orders')).length;

	it('shows a new status on the Orders page after 5 seconds, without a reload, until it is stopped', async () => {
		expect(renderAt('/orders', Orders)).not.toContain('Ready for pickup');
		const orders = backendData.orders.map((order) => (order.id === 5 ? { ...order, status: 'Ready for Pickup' } : order));
		const fetchFn = fakeGateway({ ...controlTowerAnswers, '/control-tower/orders': { data: orders } });

		const stop = keepRefreshing(fetchFn);
		expect(requestsFor(fetchFn)).toBe(0);
		await vi.advanceTimersByTimeAsync(REFRESH_MS);
		expect(requestsFor(fetchFn)).toBe(1);
		expect(renderAt('/orders', Orders)).toContain('Ready for pickup');
		await vi.advanceTimersByTimeAsync(REFRESH_MS);
		expect(requestsFor(fetchFn)).toBe(2);

		stop();
		await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
		expect(requestsFor(fetchFn)).toBe(2);
	});

	it('does not start the next refresh while a slow one is still running', async () => {
		const gateway = fakeGateway(controlTowerAnswers);
		const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
			await new Promise((done) => setTimeout(done, 2.5 * REFRESH_MS));
			return gateway(url, init);
		});

		const stop = keepRefreshing(fetchFn);
		await vi.advanceTimersByTimeAsync(3 * REFRESH_MS);
		expect(requestsFor(fetchFn)).toBe(1);
		await vi.advanceTimersByTimeAsync(REFRESH_MS);
		expect(requestsFor(fetchFn)).toBe(2);
		stop();
	});

	it('does not bring back a task that was resolved while a refresh was running', async () => {
		const gateway = fakeGateway({ ...controlTowerAnswers, '/control-tower/tasks/4': { data: backendData.tasks[3] } });
		// The refresh asked for the tasks before task 4 was resolved, but gets its answer after
		const slowRefresh = loadControlTower(async (url, init) => {
			const answer = await gateway(url as string, init);
			await new Promise((done) => setTimeout(done, 100));
			return answer;
		});
		await resolveTask(4, gateway);
		await vi.advanceTimersByTimeAsync(1000);
		await slowRefresh;

		expect(controlTower.tasks.map((task) => task.id)).not.toContain(4);
	});

	it('keeps the message about a task that could not be resolved', async () => {
		await resolveTask(4, fakeGateway({ '/control-tower/tasks/4': { status: 500 } }));
		await loadControlTower(fakeGateway(controlTowerAnswers));
		expect(controlTower.taskError).toContain('could not be resolved');
	});
});

describe('Stock watch on the Dashboard', () => {
	it('picks the products below their threshold, the emptiest first', () => {
		const stock: ApiStockItem[] = [
			...warehouseStock,
			{ sku: '01-S-P-01', quantity: 10, threshold: 8000 },
			// Out of stock, although its threshold was never set
			{ sku: '03-M-W-00', quantity: 0, threshold: 0 }
		];
		expect(lowStock(stock).map((item) => item.sku)).toEqual(['06-M-W-00', '03-M-W-00', '01-S-P-01', '03-M-B-01']);
	});

	it('shows them with the stock and threshold of the warehouse, their name and the purchase order that restocks them', () => {
		const html = renderAt('/', Dashboard);
		expect(html).toMatch(/Give Me Chocolate.*<span class="muted">03-M-B-01<\/span>/);
		expect(html).toMatch(/62 \/ 3,340/);
		expect(html).toMatch(/0 \/ 7,140/);
		expect(html).toContain('Out of stock · PO-100002 ordered');
		// PO-100003 for 03-M-B-01 has been received already
		expect(html).not.toContain('PO-100003');
		// Enough in stock, so not watched
		expect(html).not.toContain('40,000 / 10,000');
	});

	it('shows one alert for all of them, with a link to the stock', () => {
		const html = renderAt('/', Dashboard);
		expect(html.match(/<h3>Stock running low<\/h3>/g)).toHaveLength(1);
		expect(html).toContain('2 products are out of stock or below the re-order threshold: 06-M-W-00, 03-M-B-01.');
		expect(html).toContain('View stock →');
	});

	it('shows no alert when every product has enough stock', () => {
		showBackendData(warehouseStock.slice(0, 1));
		const html = renderAt('/', Dashboard);
		expect(html).not.toContain('Stock running low');
		expect(html).toContain('No product is out of stock or below its re-order threshold.');
	});
});

describe('Review feedback', () => {
	it('shows parcels with their dimensions instead of a box size', () => {
		expect(renderAt('/stock/inbound', Inbound)).toContain('Dimensions');
		expect(formatParcel({ heightMm: 150, widthMm: 150, depthMm: 150, weightGrams: 450 })).toBe('15 × 15 × 15 cm · 0.45 kg');
	});

	it('shows purchase orders on the Hong Kong page, not stock', () => {
		const html = renderAt('/organisations/hong-kong', HongKong);
		expect(html).toContain('Purchase orders');
		expect(html).not.toContain('Stock availability');
	});
});

describe('Stock and re-order thresholds', () => {
	// What the control-tower-service passes on from the warehouse; 03-M-B-00 has the default threshold
	const stock: ApiStockItem[] = [
		{ sku: '02-L-W-00', quantity: 400, threshold: 150 },
		{ sku: '02-L-W-01', quantity: 0, threshold: 50 },
		{ sku: '03-M-B-01', quantity: 62, threshold: 3340 },
		{ sku: '03-M-B-00', quantity: 50000, threshold: 0 }
	];
	const stockAnswers = {
		'/control-tower/stock': { data: stock },
		'/webshop/products': { data: [{ sku: '02-L-W-00', title: 'Mug · Large · White' }] }
	};
	const renderStock = (data: StockPageData) => {
		page.url = new URL('http://localhost/stock');
		return render(Stock, { props: { data } }).body;
	};

	it('shows each threshold next to the stock level of its product', async () => {
		const data = await loadStock({ fetch: fakeGateway(stockAnswers) as unknown as typeof fetch });
		const html = renderStock(data);

		expect(html).toContain('Re-order threshold');
		expect(html).toContain('Mug · Large · White');
		// The threshold field of each SKU holds its saved threshold
		expect(html).toMatch(/aria-label="Re-order threshold for 02-L-W-00"[^>]*value="150"|value="150"[^>]*aria-label="Re-order threshold for 02-L-W-00"/);
		expect(html).toMatch(/aria-label="Re-order threshold for 03-M-B-00"[^>]*value="0"|value="0"[^>]*aria-label="Re-order threshold for 03-M-B-00"/);
		expect(html).toContain('Below re-order threshold · 2');
	});

	it('flags a product as low once its stock is below its threshold, and out of stock at 0', () => {
		expect(stockLevelStatus({ quantity: 62, threshold: 3340 })).toBe('Low stock');
		expect(stockLevelStatus({ quantity: 150, threshold: 150 })).toBe('OK');
		expect(stockLevelStatus({ quantity: 0, threshold: 0 })).toBe('Out of stock');
		expect(stockLevelStatus({ quantity: 1, threshold: 0 })).toBe('OK');
	});

	it('accepts only a whole number of 0 or more as threshold', () => {
		expect(parseThreshold(0)).toBe(0);
		expect(parseThreshold(150)).toBe(150);
		expect(parseThreshold('150')).toBe(150);
		expect(parseThreshold(-1)).toBeNull();
		expect(parseThreshold(2.5)).toBeNull();
		expect(parseThreshold('')).toBeNull();
		expect(parseThreshold(null)).toBeNull();
	});

	it('saves a threshold by its SKU and shows the backend message when it is refused', async () => {
		const fetchFn = fakeGateway({ '/control-tower/stock/02-L-W-00': { data: { sku: '02-L-W-00', quantity: 400, threshold: 200 } } });
		await expect(setStockThreshold('02-L-W-00', 200, fetchFn)).resolves.toMatchObject({ threshold: 200 });
		expect(fetchFn).toHaveBeenCalledWith(
			`${API_URL}/control-tower/stock/02-L-W-00`,
			expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ threshold: 200 }) })
		);

		const refused = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Stock item not found' } }), { status: 404 }));
		await expect(setStockThreshold('99-X-X-99', 10, refused)).rejects.toThrow('Stock item not found');
	});

	it('still opens, and says so, when the warehouse cannot be reached', async () => {
		const data = await loadStock({ fetch: fakeGateway({}) as unknown as typeof fetch });
		expect(data).toMatchObject({ stock: [], loadFailed: true });
		expect(renderStock(data)).toContain('the warehouse could not be reached');
	});
});

describe('Layouts', () => {
	it('shows the Control Tower header on normal pages', () => {
		page.url = new URL('http://localhost/orders');
		const html = render(Layout, { props: { children: pageContent } }).body;
		expect(html).toContain('Control Tower');
		expect(html).toContain('data-theme="control-tower"');
		expect(html).toContain('page content');
	});

	it("shows the organisation's own name and colours on its page", () => {
		page.url = new URL('http://localhost/organisations/printz');
		const html = render(Layout, { props: { children: pageContent } }).body;
		expect(html).toContain('Production portal');
		expect(html).toContain('data-theme="printz"');
	});

	it('shows a tab for every organisation', () => {
		page.url = new URL('http://localhost/organisations/dhl');
		const html = render(OrganisationsLayout, { props: { children: pageContent } }).body;
		for (const name of ['Hong Kong Novelty Goods Inc.', 'PRINTZ', 'DHL']) expect(html).toContain(name);
	});
});

// The supply chain overview on the Dashboard, and the shipment tracker coloured by status
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ invalidate: vi.fn(), goto: vi.fn() }));

import type { ApiStockItem } from '#lib/api.ts';
import type { OrderView, ProductionOrderView, ShipmentView } from '#lib/controlTower.svelte.ts';
import { problemOf, type PurchaseOrder } from '#lib/purchaseOrders.ts';
import { supplyChainOf } from '#lib/supplyChain.ts';
import { fire } from './purchaseOrders.fixtures.ts';
import { loaded as salesTrends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';

// A purchase order customer order 114 waits for, with the given status
const po = (status: string | null, changes: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
	id: 100005,
	sku: '03-M-W-00',
	quantity: 200,
	orderId: 114,
	sent: true,
	status,
	expectedArrival: '2099-01-20T13:00:00+01:00',
	exceptions: [],
	...changes
});
const dashboard = (rows: PurchaseOrder[]) =>
	render(Dashboard, { props: { data: { purchaseOrders: rows, error: null, salesTrends }, params: {} } }).body;

describe('The supply chain overview', () => {
	// An order of the Control Tower, at the organisation that has it now
	const order = (id: number, ownerName: string, delivered = false): OrderView => ({
		id,
		customerId: 1,
		customer: null,
		items: [],
		ownerName,
		partner: undefined,
		status: delivered ? 'Delivered' : 'Picking',
		estimatedDelivery: '2099-01-20T12:00:00.000Z',
		delivered,
		daysLate: 0,
		overdue: false
	});
	const shipment = (id: number, route: string, status: string): ShipmentView => ({
		id,
		orderId: id,
		route,
		status,
		expectedDelivery: null,
		international: route.startsWith('Hong Kong')
	});
	const production = (id: number, status: string): ProductionOrderView => ({ id, orderId: id, sku: 'X', items: [], status, expectedDelivery: null });
	const stock = (sku: string, quantity: number, threshold: number): ApiStockItem => ({ sku, quantity, threshold }) as ApiStockItem;
	const nothing = { orders: [], shipments: [], productionOrders: [], stock: [], purchaseOrders: [] };

	it('counts the orders at each organisation, and the delivered ones', () => {
		const chain = supplyChainOf({
			...nothing,
			orders: [order(1, 'Webshop'), order(2, 'Warehouse'), order(3, 'Warehouse'), order(4, 'PRINTZ'), order(5, 'DHL', true), order(6, 'DHL')]
		});
		expect(chain.customers.orders).toBe(6);
		expect(chain.webshop.orders).toBe(1);
		expect(chain.warehouse.orders).toBe(2);
		expect(chain.printz.orders).toBe(1);
		expect(chain.delivered.orders).toBe(1);
	});

	it('counts the shipments DHL has on the road on each route, and the ones stuck in customs', () => {
		const chain = supplyChainOf({
			...nothing,
			shipments: [
				shipment(1, 'Warehouse → PRINTZ', 'In transit'),
				shipment(2, 'Warehouse → PRINTZ', 'Delivered'),
				shipment(3, 'PRINTZ → Customer', 'Picked up'),
				shipment(4, 'Hong Kong → Warehouse', 'In transit'),
				shipment(5, 'Hong Kong → Warehouse', 'Stuck in customs')
			]
		});
		expect([chain.toPrintz.onTheRoad, chain.toCustomers.onTheRoad, chain.fromHongKong.onTheRoad]).toEqual([1, 1, 2]);
		expect(chain.fromHongKong.inCustoms).toBe(1);
		expect(chain.problems).toEqual([{ where: 'DHL Int.', what: 'PO-5 · Stuck in customs', tone: 'danger' }]);
	});

	it('counts the purchase orders Hong Kong still has, and shows the problems it reported', () => {
		const chain = supplyChainOf({ ...nothing, purchaseOrders: [po('Preparing', { exceptions: [fire] }), po('Ready for pickup', { id: 2 }), po('In transit', { id: 3 })] });
		expect(chain.noveltyGoods.orders).toBe(2);
		expect(chain.noveltyGoods).toMatchObject({ status: 'Problem', tone: 'danger' });
		expect(chain.problems).toEqual([{ where: 'Novelty Goods', what: '03-M-W-00 · incident', tone: 'danger' }]);
	});

	it('colours the warehouse by its stock and PRINTZ by its delayed production orders', () => {
		expect(supplyChainOf(nothing).warehouse).toMatchObject({ status: 'OK', tone: 'ok' });
		const low = supplyChainOf({ ...nothing, stock: [stock('A', 5, 10)] });
		expect(low.warehouse).toMatchObject({ status: 'Low stock', tone: 'warning' });
		const empty = supplyChainOf({ ...nothing, stock: [stock('A', 5, 10), stock('B', 0, 10)], productionOrders: [production(1, 'Delayed')] });
		expect(empty.warehouse).toMatchObject({ status: 'Out of stock', tone: 'danger' });
		expect(empty.printz).toMatchObject({ status: 'Delayed', tone: 'warning' });
		expect(empty.problems.map((problem) => problem.what)).toEqual([
			'1 product out of stock',
			'1 product below the re-order threshold',
			'1 production order delayed'
		]);
	});

	it('is on the Dashboard, right above the shipment on its way, and says when nothing is wrong', () => {
		const html = dashboard([po('In transit')]);
		expect(html.indexOf('Supply chain overview')).toBeLessThan(html.indexOf('Shipment on its way'));
		expect(html).toContain('Nothing is wrong right now.');
	});

	it('links every location and DHL route to its page in the Control Tower', () => {
		const html = dashboard([]);
		for (const href of [
			'/orders',
			'/orders?status=Created',
			'/stock',
			'/organisations/printz',
			'/orders?status=Delivered',
			'/organisations/hong-kong',
			`/organisations/dhl?route=${encodeURIComponent('Warehouse → PRINTZ')}`,
			`/organisations/dhl?route=${encodeURIComponent('PRINTZ → Customer')}`,
			`/organisations/dhl?route=${encodeURIComponent('Hong Kong → Warehouse')}`
		]) {
			expect(html).toContain(`href="${href}"`);
		}
	});
});

describe('The shipment on its way, coloured by status', () => {
	it('shows the done steps green, the current step and the steps to come yellow', () => {
		const html = dashboard([po('In transit')]);
		expect(html.match(/class="step done"/g)).toHaveLength(2);
		expect(html).toContain('class="step current"');
		expect(html.match(/class="step todo"/g)).toHaveLength(1);
		expect(html.match(/ Done<\/span>/g)).toHaveLength(2);
		expect(html).toContain('In transit · arrives 20 Jan 2099');
	});

	it('shows a step DHL is held up at red, with the problem in words, also in the pill', () => {
		const html = dashboard([po('Stuck in customs')]);
		expect(html).toContain('class="step issue"');
		expect(html).toContain('Problem:</span>');
		expect(html).toContain('<span class="pill danger">Stuck in customs</span>');
		expect(html).toContain('Expected 20 Jan 2099 · may be late');
	});

	it('shows a problem Hong Kong reported at the first step', () => {
		expect(problemOf(po('Preparing', { exceptions: [fire] }))).toBe('Incident');
		expect(dashboard([po('Preparing', { exceptions: [fire] })])).toContain('<span class="pill danger">Incident</span>');
	});

	it('has no problem when Hong Kong and DHL are on schedule', () => {
		expect(problemOf(po('In transit'))).toBeNull();
		// A problem Hong Kong solved before DHL picked the order up
		expect(problemOf(po('Picked up', { exceptions: [fire] }))).toBeNull();
	});
});

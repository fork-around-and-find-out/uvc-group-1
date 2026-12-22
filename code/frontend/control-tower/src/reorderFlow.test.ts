// Following a purchase order from Hong Kong to the warehouse: the Dashboard, the inbound deliveries, the Stock page,
// and the Hong Kong and DHL pages all show the real ones
import { render } from 'svelte/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ invalidate, goto: vi.fn() }));

import { API_URL, type ApiDhlShipment } from '#lib/api.ts';
import { showData } from '#lib/controlTower.svelte.ts';
import {
	PURCHASE_ORDERS_URL,
	hasOpenException,
	onTheWay,
	refreshPurchaseOrders,
	stepOf,
	toFollow,
	type PurchaseOrder
} from '#lib/purchaseOrders.ts';
import { fire, loaded, purchaseOrders } from './purchaseOrders.fixtures.ts';
import { loaded as salesTrends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import Dhl from './routes/organisations/dhl/+page.svelte';
import HongKong from './routes/organisations/hong-kong/+page.svelte';
import Stock from './routes/stock/+page.svelte';
import Inbound from './routes/stock/inbound/+page.svelte';
import { load as loadInbound } from './routes/stock/inbound/+page.ts';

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
const data = (rows: PurchaseOrder[]) => ({ purchaseOrders: rows, error: null });
const dashboard = (rows: PurchaseOrder[]) => render(Dashboard, { props: { data: { ...data(rows), salesTrends }, params: {} } }).body;

describe('The shipment on the Dashboard', () => {
	it('is a purchase order a customer waits for first, then the furthest on its way, then the first to arrive', () => {
		const stock = { orderId: null };
		expect(toFollow([po('In transit', { id: 1, ...stock }), po('Confirmed', { id: 2 })])?.id).toBe(2);
		expect(toFollow([po('Confirmed', { id: 1 }), po('Picked up', { id: 2 })])?.id).toBe(2);
		expect(toFollow([po('Confirmed', { id: 1, ...stock }), po('Ready for pickup', { id: 2, ...stock })])?.id).toBe(2);
		expect(toFollow([po('In transit', { id: 1 }), po('In transit', { id: 2, expectedArrival: '2099-01-02T13:00:00+01:00' })])?.id).toBe(2);
		expect(toFollow([po('Received')])).toBeUndefined();
	});

	it('shows its number, what it is for, its status and its arrival', () => {
		const html = dashboard([...purchaseOrders, po('In transit')]);
		expect(html).toContain('Shipment on its way · PO-100005');
		expect(html).toContain('order #114 waits for it');
		expect(html).toContain('In transit · arrives 20 Jan 2099');
		expect(html).not.toContain('Shipment on its way · PO-101<');
	});

	it('has a step for every status of Hong Kong, DHL and the warehouse', () => {
		const steps = (...statuses: (string | null)[]) => statuses.map((status) => stepOf(po(status)));
		expect(steps(null, 'Confirmed', 'Preparing')).toEqual([0, 0, 0]);
		expect(steps('Ready for pickup', 'Pickup planned')).toEqual([1, 1]);
		expect(steps('Picked up', 'Processing', 'In transit', 'Staff shortage', 'Road accident', 'Stuck in customs')).toEqual([2, 2, 2, 2, 2, 2]);
		expect(steps('Delivered')).toEqual([3]);
	});

	it('is left out when nothing is on its way', () => {
		expect(dashboard([po('Received')])).not.toContain('Shipment on its way');
	});
});

describe('The inbound deliveries', () => {
	const parcels = { 100005: { heightMm: 1000, widthMm: 800, depthMm: 1200, weightGrams: 50000 } };
	const inbound = (rows: PurchaseOrder[]) => render(Inbound, { props: { data: { ...data(rows), parcels } } }).body;

	it('lists the purchase orders that have not been received, the first to arrive first', () => {
		expect(onTheWay([...purchaseOrders, po('In transit')]).map(({ id }) => id)).toEqual([100002, 100004, 100001, 100005]);
		const html = inbound([...purchaseOrders, po('Stuck in customs')]);
		expect(html).toContain('4 purchase orders on their way');
		expect(html).toContain('Stuck in customs');
		// What DHL has, with its size and weight; the others are still in Hong Kong
		expect(html).toContain('100 × 80 × 120 cm · 50 kg');
		expect(html.match(/Not at DHL yet/g)).toHaveLength(3);
		// Received, so it isn't on its way anymore
		expect(html).not.toContain('PO-100003');
	});

	it('says so when nothing is on its way', () => {
		expect(inbound([po('Received')])).toContain('Nothing is on its way.');
	});

	it('loads the purchase orders, and the size of their parcels from DHL', async () => {
		const parcel = { gfuOrderId: 100005, heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200, weightGrams: 50000 };
		const answers: Record<string, unknown> = {
			[PURCHASE_ORDERS_URL]: purchaseOrders,
			[`${API_URL}/dhl/orders?route=Hong%20Kong%20-%20warehouse`]: [parcel]
		};
		const fetch = vi.fn(async (url: unknown) => new Response(JSON.stringify({ data: answers[String(url)] })));
		expect(await loadInbound({ fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({ ...loaded, parcels });
	});

	it('still shows the purchase orders when DHL can not be reached', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetch = vi.fn(async (url: unknown) =>
			String(url) === PURCHASE_ORDERS_URL ? new Response(JSON.stringify({ data: purchaseOrders })) : new Response('{}', { status: 502 })
		);
		const result = await loadInbound({ fetch: fetch as unknown as typeof globalThis.fetch });
		expect(result).toEqual({ ...loaded, parcels: null });
		expect(render(Inbound, { props: { data: result } }).body).toContain('DHL could not be reached');
	});

	it('are counted on the Stock page, with the next arrival', () => {
		const stock = (rows: PurchaseOrder[]) =>
			render(Stock, { props: { data: { stock: [], titles: {}, purchaseOrders: rows, stockTasks: [], loadFailed: false } } }).body;
		expect(stock([po('In transit'), po('Received', { id: 100006 })])).toContain('Next arrival: 20 Jan 2099');
		expect(stock([])).toContain('View deliveries');
	});
});

describe('The organisation pages', () => {
	it('show on the Hong Kong page which order waits for a purchase order, or that it refills the stock', () => {
		const html = render(HongKong, { props: { data: data([po('Preparing')]), params: {} } }).body;
		expect(html).toContain('For order');
		expect(html).toContain('<td>#114</td>');
		expect(render(HongKong, { props: { data: data([po('Preparing', { orderId: null })]), params: {} } }).body).toContain('<td>Stock</td>');
	});

	it('count an exception as resolved once DHL has the purchase order', () => {
		const withException = (status: string) => po(status, { exceptions: [fire] });
		expect(hasOpenException(withException('Preparing'))).toBe(true);
		for (const status of ['Ready for pickup', 'Picked up', 'In transit', 'Stuck in customs', 'Delivered', 'Received']) {
			expect(hasOpenException(withException(status))).toBe(false);
		}
	});

	it('show what DHL brings from Hong Kong as a purchase order, with its own arrival', () => {
		// Customer order 5 has the same number as the purchase order, but is something else
		const shipment = { id: 1, gfuOrderId: 5, route: 'Hong Kong - warehouse', orderStatus: { id: 3, label: 'in transit' }, expectedDeliveryDate: null };
		const order = { id: 5, customer: 1, currentOwner: 1, status: 'PICKING', estimatedDeliveryTime: '2098-03-03T12:00:00.000Z' };
		const controlTowerData = { organizations: [], orders: [order], tasks: [], statusChanges: [] };
		// Only the first three matter here
		(showData as (...args: unknown[]) => void)(controlTowerData, null, [shipment] as ApiDhlShipment[]);

		const html = render(Dhl, { props: { data: data([po('In transit', { id: 5 })]), params: {} } }).body;
		expect(html).toContain('PO-5');
		expect(html).toContain('For order #114');
		expect(html).not.toContain('#5');
		expect(html).toContain('20 Jan 2099');
		expect(html).not.toContain('03 Mar 2098');
	});
});

describe('An open page', () => {
	afterEach(() => vi.useRealTimers());

	it('gets the purchase orders again every 5 seconds, until it closes', () => {
		vi.useFakeTimers();
		const stop = refreshPurchaseOrders();
		vi.advanceTimersByTime(10_000);
		expect(invalidate).toHaveBeenCalledTimes(2);
		expect(invalidate).toHaveBeenCalledWith(PURCHASE_ORDERS_URL);

		stop();
		vi.advanceTimersByTime(10_000);
		expect(invalidate).toHaveBeenCalledTimes(2);
	});
});

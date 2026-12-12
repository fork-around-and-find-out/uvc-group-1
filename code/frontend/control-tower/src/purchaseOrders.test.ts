// US-017: all purchase orders and their statuses in the Hong Kong section, late ones also on the dashboard
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import {
	PURCHASE_ORDERS_URL,
	isLate,
	latePurchaseOrders,
	loadPurchaseOrders,
	sortByExpectedArrival
} from '#lib/purchaseOrders.ts';
import { loaded, purchaseOrders } from './purchaseOrders.fixtures.ts';
import { loaded as salesTrends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import { load as loadDashboard } from './routes/+page.ts';
import HongKong from './routes/organisations/hong-kong/+page.svelte';
import { load as loadHongKong } from './routes/organisations/hong-kong/+page.ts';

type PageData = typeof loaded;

const renderHongKong = (data: PageData) => render(HongKong, { props: { data, params: {} } }).body;
const renderDashboard = (data: PageData) => render(Dashboard, { props: { data: { ...data, salesTrends }, params: {} } }).body;

// The table row of one purchase order
const rowOf = (html: string, poNumber: string) => {
	const start = html.lastIndexOf('<tr', html.indexOf(poNumber));
	return html.slice(start, html.indexOf('</tr>', start));
};

// A fetch that answers like the gateway does
const fakeFetch = (status: number, body: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

// Hong Kong reports every status and expected arrival to the Control Tower, which the section reads
describe('The section receives the data Hong Kong reports, through the API gateway', () => {
	it('loads the purchase orders from /control-tower/purchase-orders on the gateway', async () => {
		const fetch = fakeFetch(200, { meta: {}, data: purchaseOrders });

		const result = await loadPurchaseOrders(fetch);

		expect(fetch).toHaveBeenCalledWith(PURCHASE_ORDERS_URL);
		expect(PURCHASE_ORDERS_URL).toMatch(/\/control-tower\/purchase-orders$/);
		expect(result).toEqual({ purchaseOrders, error: null });
	});

	it('uses that API on the Hong Kong page and on the dashboard', async () => {
		// The load functions only use fetch from the load event
		const fetchHongKong = fakeFetch(200, { meta: {}, data: purchaseOrders });
		expect(await loadHongKong({ fetch: fetchHongKong } as unknown as Parameters<typeof loadHongKong>[0])).toEqual(loaded);
		expect(fetchHongKong).toHaveBeenCalledWith(PURCHASE_ORDERS_URL);

		const fetchDashboard = fakeFetch(200, { meta: {}, data: purchaseOrders });
		expect(await loadDashboard({ fetch: fetchDashboard } as unknown as Parameters<typeof loadDashboard>[0])).toMatchObject(loaded);
		expect(fetchDashboard).toHaveBeenCalledWith(PURCHASE_ORDERS_URL);
	});

	it('shows an error instead of the list when the service answers with an error', async () => {
		const result = await loadPurchaseOrders(fakeFetch(502, { error: 'hong-kong-service is unavailable' }));
		expect(result.purchaseOrders).toEqual([]);
		expect(result.error).toContain('502');

		const html = renderHongKong(result);
		expect(html).toContain('Could not load the purchase orders');
		expect(renderDashboard(result)).toContain('Could not load the purchase orders');
	});

	it('shows an error when the gateway cannot be reached at all', async () => {
		const result = await loadPurchaseOrders(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
		expect(result).toEqual({ purchaseOrders: [], error: 'The Control Tower could not be reached.' });
	});
});

describe('Each purchase order shows its number, SKU, quantity, status and expected arrival date', () => {
	it('shows every field of every purchase order on the Hong Kong page', () => {
		const html = renderHongKong(loaded);
		for (const header of ['Purchase order', 'SKU', 'Quantity', 'Status', 'Expected arrival']) {
			expect(html).toContain(header);
		}

		const row = rowOf(html, 'PO-100001');
		expect(row).toContain('02-L-W-01');
		expect(row).toContain('200');
		expect(row).toContain('Preparing');
		expect(row).toContain('14 Jan 2099');
	});

	it('shows a purchase order Hong Kong has not reported on yet, without an expected arrival, last', () => {
		const notSent = { id: 100005, sku: '03-M-W-00', quantity: 10, orderId: null, sent: false, status: null, expectedArrival: null, exceptions: [] };
		const html = renderHongKong({ purchaseOrders: [notSent, ...purchaseOrders], error: null });
		const row = rowOf(html, 'PO-100005');
		expect(row).toContain('Not sent');
		expect(row).toContain('–');
		expect(row).not.toContain('Late');
		expect(html.indexOf('PO-100005')).toBeGreaterThan(html.indexOf('PO-100001'));
	});
});

describe('The Control Tower shows the latest status of each purchase order', () => {
	it('shows the status the API returns for each purchase order', () => {
		const html = renderHongKong(loaded);
		for (const po of purchaseOrders) {
			expect(rowOf(html, `PO-${po.id}`)).toContain(po.status);
		}
	});
});

// Late: the expected arrival has passed and the warehouse hasn't received the order yet
describe('A purchase order past its expected arrival date without being received is flagged "late"', () => {
	it('highlights a late purchase order and labels it "Late"', () => {
		const row = rowOf(renderHongKong(loaded), 'PO-100002');
		expect(row).toContain('class="late"');
		expect(row).toContain('Late');
	});

	it('does not flag a purchase order the warehouse has received', () => {
		const row = rowOf(renderHongKong(loaded), 'PO-100003');
		expect(row).toContain('Received');
		expect(row).not.toContain('late');
		expect(row).not.toContain('Late');
	});

	it('flags a purchase order that is ready for pickup but past its expected arrival', () => {
		expect(isLate({ ...purchaseOrders[2], status: 'Ready for pickup' })).toBe(true);
	});

	it('does not flag a purchase order that is still on time', () => {
		expect(rowOf(renderHongKong(loaded), 'PO-100001')).not.toContain('Late');
	});

	it('counts the late purchase orders in the card header', () => {
		expect(renderHongKong(loaded)).toContain('4 purchase orders · 1 late');
	});
});

describe('A late purchase order is shown on the dashboard and in the Hong Kong section', () => {
	it('lists only the late purchase orders on the dashboard, with a link to the Hong Kong section', () => {
		const html = renderDashboard(loaded);
		expect(html).toContain('Late purchase orders');
		expect(html).toContain('PO-100002');
		expect(html).toContain('href="/organisations/hong-kong"');
		for (const onTime of ['PO-100001', 'PO-100003', 'PO-100004']) expect(html).not.toContain(onTime);
	});

	it('says so on the dashboard when no purchase order is late', () => {
		const html = renderDashboard({ purchaseOrders: purchaseOrders.filter((po) => !isLate(po)), error: null });
		expect(html).toContain('No late purchase orders.');
	});

	it('picks the late purchase orders, the longest overdue first', () => {
		const second = { ...purchaseOrders[1], id: 100009, expectedArrival: '2019-06-01T13:00:00+02:00' };
		expect(latePurchaseOrders([...purchaseOrders, second]).map((po) => po.id)).toEqual([100009, 100002]);
	});
});

describe('I can sort by expected arrival date', () => {
	it('sorts earliest first or latest first', () => {
		const numbers = (direction: 'asc' | 'desc') =>
			sortByExpectedArrival(purchaseOrders, direction).map((po) => po.id);
		expect(numbers('asc')).toEqual([100003, 100002, 100004, 100001]);
		expect(numbers('desc')).toEqual([100001, 100004, 100002, 100003]);
	});

	it('does not change the list it is given', () => {
		const before = purchaseOrders.map((po) => po.id);
		sortByExpectedArrival(purchaseOrders, 'desc');
		expect(purchaseOrders.map((po) => po.id)).toEqual(before);
	});

	it('shows the Hong Kong page earliest arrival first, with a button on the Expected arrival column', () => {
		const html = renderHongKong(loaded);
		const positions = ['PO-100003', 'PO-100002', 'PO-100004', 'PO-100001'].map((po) => html.indexOf(po));
		expect(positions).toEqual([...positions].sort((a, b) => a - b));
		expect(html).toContain('aria-sort="ascending"');
		expect(html).toMatch(/<button[^>]*class="sort-button"/);
	});
});

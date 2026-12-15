// US-020: supplier exceptions shown on the affected purchase order in the Control Tower
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import { PURCHASE_ORDERS_URL, hasOpenException, loadPurchaseOrders, openExceptions } from '#lib/purchaseOrders.ts';
import { fire, loaded, purchaseOrders, shortage } from './purchaseOrders.fixtures.ts';
import HongKong from './routes/organisations/hong-kong/+page.svelte';

const renderHongKong = (data = loaded) => render(HongKong, { props: { data, params: {} } }).body;

// The table row of one purchase order
const rowOf = (html: string, poNumber: string) => {
	const start = html.lastIndexOf('<tr', html.indexOf(poNumber));
	return html.slice(start, html.indexOf('</tr>', start));
};

// The classes on the row itself, not on what is inside it
const rowClasses = (row: string) => row.match(/^<tr(?: class="([^"]*)")?/)?.[1]?.split(' ') ?? [];

const byId = (id: number) => purchaseOrders.find((po) => po.id === id)!;

describe('The Control Tower gets exceptions from the Hong Kong service API', () => {
	// Hong Kong sends each exception to the Control Tower, which lists it on the purchase order
	it('loads the exceptions with the purchase orders', async () => {
		const fetch = vi.fn(async () => new Response(JSON.stringify({ meta: {}, data: purchaseOrders }), { status: 200 }));

		const result = await loadPurchaseOrders(fetch);

		expect(fetch).toHaveBeenCalledWith(PURCHASE_ORDERS_URL);
		expect(result.purchaseOrders.find((po) => po.id === 100004)?.exceptions).toEqual([fire]);
	});
});

describe('The exception type, description, delay and time reported are shown on the purchase order', () => {
	it('shows every part of the exception in the row of its purchase order', () => {
		const row = rowOf(renderHongKong(), 'PO-100004');
		expect(row).toContain('Incident');
		expect(row).toContain('Fire in the factory');
		expect(row).toContain('+5 days delay');
		// 13:20 CET, whatever time zone the test runs in
		expect(row).toContain('reported 10 Dec, 13:20');
	});

	it('writes a delay of one day as "1 day"', () => {
		expect(rowOf(renderHongKong(), 'PO-100003')).toContain('+1 day delay');
	});

	it('shows "None" for a purchase order without exceptions', () => {
		const row = rowOf(renderHongKong(), 'PO-100001');
		expect(row).toContain('None');
		expect(row).not.toContain('reported');
	});

	it('has an Exceptions column', () => {
		expect(renderHongKong()).toContain('<th>Exceptions</th>');
	});
});

describe('Purchase orders with an open exception are highlighted', () => {
	it('highlights a purchase order with an open exception', () => {
		expect(rowClasses(rowOf(renderHongKong(), 'PO-100004'))).toContain('exception');
	});

	it('does not highlight a purchase order without exceptions', () => {
		expect(rowClasses(rowOf(renderHongKong(), 'PO-100001'))).not.toContain('exception');
	});

	it.each([
		['Hong Kong has the order ready for pickup', 'Ready for pickup'],
		['the warehouse has received the order', 'Received']
	])('treats an exception as resolved once %s', (_, status) => {
		const po = { ...byId(100003), status, exceptions: [shortage] };
		const html = renderHongKong({ purchaseOrders: [po], error: null });
		const row = rowOf(html, 'PO-100003');
		expect(row).toContain('Blank mugs ran out');
		expect(row).toContain('resolved');
		expect(rowClasses(row)).not.toContain('exception');
		expect(html).toContain('0 with an open exception');
		expect(openExceptions(po)).toEqual([]);
		expect(hasOpenException(po)).toBe(false);
	});

	it('keeps a late purchase order with an open exception marked late too', () => {
		const lateWithException = { ...byId(100002), exceptions: [shortage] };
		const row = rowOf(renderHongKong({ purchaseOrders: [lateWithException], error: null }), 'PO-100002');
		expect(rowClasses(row)).toEqual(expect.arrayContaining(['late', 'exception']));
		expect(row).toContain('Late');
	});

	it('counts the purchase orders with an open exception in the card header', () => {
		expect(renderHongKong()).toContain('4 purchase orders · 1 late · 1 with an open exception');
	});
});

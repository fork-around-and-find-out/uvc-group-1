// The supply chain overview on the Dashboard (sample data for now), and the shipment tracker coloured by status
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ invalidate: vi.fn(), goto: vi.fn() }));

import { problemOf, type PurchaseOrder } from '#lib/purchaseOrders.ts';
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
	const html = dashboard([po('In transit')]);

	it('is on the Dashboard, right above the shipment on its way', () => {
		expect(html).toContain('Supply chain overview');
		expect(html.indexOf('Supply chain overview')).toBeLessThan(html.indexOf('Shipment on its way'));
	});

	it('shows every location with its orders and its status in words', () => {
		for (const text of ['Customers', 'Webshop', 'Warehouse', 'PRINTZ', 'Delivered', 'Novelty Goods']) {
			expect(html).toContain(text);
		}
		for (const count of ['182', '40', '22', '68', '214']) expect(html).toContain(`${count} <span class="visually-hidden">orders</span>`);
		expect(html).toContain('Low stock');
		expect(html).toContain('Problem');
	});

	it('shows the orders DHL has on the road, and the ones in customs', () => {
		expect(html).toContain('DHL NL');
		expect(html).toContain('DHL Int.');
		for (const count of ['8', '36', '2']) expect(html).toContain(`${count} <span class="visually-hidden">orders on the road</span>`);
		expect(html).toContain('1 in customs');
	});

	it('lists the problems', () => {
		expect(html).toContain('printer fault');
		expect(html).toContain('03 M P out of stock');
		expect(html).toContain('customs hold');
		expect(html).toContain('02 L W low');
	});

	it('links every location and DHL route to its page in the Control Tower', () => {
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

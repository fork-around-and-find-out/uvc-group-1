// US-026: an alert in the Control Tower as soon as an organisation reports a delay, on the Dashboard and on the
// page of the organisation that reported it
import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The organisation pages read the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import { API_URL, type ApiDelay } from '#lib/api.ts';
import { controlTower, loadControlTower, type OrderView } from '#lib/controlTower.svelte.ts';
import { delayAlerts } from '#lib/delays.ts';
import { loaded } from './purchaseOrders.fixtures.ts';
import { loaded as salesTrends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import OrganisationsLayout from './routes/organisations/+layout.svelte';

const order = (id: number, ownerName: string, status: string, type: 'B2B' | 'B2C', delivered = false): OrderView => ({
	id,
	customerId: id,
	customer: { name: `Customer ${id}`, type, email: 'customer@example.com', phone: '+31600000000' },
	items: [],
	ownerName,
	partner: undefined,
	status,
	estimatedDelivery: '2026-12-22T12:00:00.000Z',
	delivered,
	daysLate: 0,
	overdue: false
});

const delay = (id: number, orderId: number, author: string, days: number, reason: string | null, purchaseOrderId: number | null = null): ApiDelay => ({
	id,
	orderId,
	purchaseOrderId,
	author,
	days,
	reason,
	reportedAt: `2026-12-14T0${id}:00:00.000Z`
});

const orders = [order(116, 'DHL', 'Staff shortage', 'B2C'), order(117, 'Warehouse', 'Received', 'B2B'), order(118, 'DHL', 'Delivered', 'B2C', true)];

// Newest first, as the Control Tower keeps them
const delays = [
	delay(4, 118, 'DHL', 1, 'road accident'),
	delay(3, 117, 'Hong Kong', 3, null, 100005),
	delay(2, 116, 'DHL', 2, 'staff shortage'),
	delay(1, 116, 'Warehouse', 2, null)
];

beforeEach(() => {
	controlTower.orders = orders;
	controlTower.delays = delays;
});

afterEach(() => {
	controlTower.orders = [];
	controlTower.delays = [];
	vi.restoreAllMocks();
});

describe('The delay alert', () => {
	it('shows the newest delay with the order number, owner, status, B2B or B2C, why and the new expected delivery', () => {
		const [alert] = delayAlerts([delays[2]], orders);
		expect(alert.title).toBe('Order #116 is delayed');
		expect(alert.message).toBe(
			'DHL reported a delay of 2 days (staff shortage). Owner: DHL · Status: Staff shortage · B2C · Now expected on 22 Dec 2026.'
		);
		expect(alert.tone).toBe('warning');
		expect(alert.link.href).toBe('/tasks');
	});

	it('names the purchase order when the order waits for stock from Hong Kong', () => {
		const [alert] = delayAlerts([delays[1]], orders);
		expect(alert.message).toContain('Hong Kong reported a delay of 3 days on PO-100005.');
		expect(alert.message).toContain('· B2B ·');
	});

	it('says "day" for a delay of one day and leaves out the reason when there is none', () => {
		const [alert] = delayAlerts([delay(5, 116, 'PRINTZ', 1, null)], orders);
		expect(alert.message).toContain('PRINTZ reported a delay of 1 day. Owner:');
	});

	it('is one alert for all the delays: the newest in full, then the other delayed orders, each once', () => {
		const alerts = delayAlerts(delays, orders);
		expect(alerts).toHaveLength(1);
		expect(alerts[0].id).toBe('delay-3');
		expect(alerts[0].title).toBe('Order #117 is delayed');
		expect(alerts[0].message).toContain('+1 more delayed order: #116');

		const third = order(119, 'PRINTZ', 'Delayed', 'B2C');
		const withThird = [delay(6, 119, 'PRINTZ', 2, null), ...delays];
		expect(delayAlerts(withThird, [...orders, third])[0].message).toContain('+2 more delayed orders: #117, #116');
	});

	it('is red when one of the delayed orders is a business order', () => {
		expect(delayAlerts(delays, orders)[0].tone).toBe('danger');
	});

	it('leaves out orders the customer already has, and is not shown when no order is delayed', () => {
		expect(delayAlerts([delays[0]], orders)).toEqual([]);
		expect(delayAlerts([], orders)).toEqual([]);
	});

	it("on an organisation's page only counts the delays it reported", () => {
		expect(delayAlerts(delays, orders, 'dhl').map((alert) => alert.id)).toEqual(['delay-2']);
		expect(delayAlerts(delays, orders, 'hong-kong').map((alert) => alert.id)).toEqual(['delay-3']);
		expect(delayAlerts(delays, orders, 'printz')).toEqual([]);
	});

	it('pops up once on the Dashboard', () => {
		page.url = new URL('http://localhost/');
		const props = { data: { ...loaded, salesTrends, parcels: {} }, params: {} };
		const html = render(Dashboard as Component<Record<string, unknown>>, { props }).body;
		expect(html).toContain('<h3>Order #117 is delayed</h3>');
		expect(html).toContain('+1 more delayed order: #116');
		expect(html.match(/is delayed<\/h3>/g)).toHaveLength(1);
	});

	it('pops up on the page of the organisation that reported the delay', () => {
		page.url = new URL('http://localhost/organisations/dhl');
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(OrganisationsLayout, { props: { children } }).body;
		expect(html).toContain('DHL reported a delay of 2 days (staff shortage)');
		expect(html).not.toContain('Hong Kong reported');
	});
});

describe('Loading the delays', () => {
	const answers: Record<string, unknown> = {
		'/control-tower/organizations': [{ id: 4, name: 'DHL' }],
		'/control-tower/orders': [
			{ id: 116, customer: 1, currentOwner: 4, status: 'staff shortage', estimatedDeliveryTime: '2026-12-22T12:00:00.000Z' }
		],
		'/control-tower/tasks': [],
		'/control-tower/status-changes': [],
		// The control-tower-service sends them oldest first
		'/control-tower/delays': [delays[3], delays[2]]
	};

	const fakeGateway = (failing: string | null = null) =>
		vi.fn(async (url: string | URL | Request) => {
			const path = String(url).replace(API_URL, '');
			if (path === failing || !(path in answers)) return new Response('{}', { status: 502 });
			return new Response(JSON.stringify({ meta: {}, data: answers[path] }), { status: 200 });
		});

	it('loads them through the API gateway, newest first', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fetchFn = fakeGateway();
		await loadControlTower(fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/control-tower/delays`);
		expect(controlTower.delays.map((d) => d.id)).toEqual([2, 1]);
	});

	it('still shows everything else, without delay alerts, when the delays can not be loaded', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await loadControlTower(fakeGateway('/control-tower/delays'));
		expect(controlTower.status).toBe('ready');
		expect(controlTower.orders).toHaveLength(1);
		expect(controlTower.delays).toEqual([]);
	});
});

// Smoke tests: every page renders without crashing and shows the main parts from the prototype.
import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

// The pages read the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import { formatParcel, orders } from '#lib/sampleData.ts';
import { resolveTask, tasks } from '#lib/tasks.svelte.ts';
import { loaded } from './purchaseOrders.fixtures.ts';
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

// Any page component, whatever props it takes
type Page = Component<never>;

// The dashboard and the Hong Kong page get their purchase orders from their load function
const pagesWithData = new Set<Page>([Dashboard, HongKong]);

// Opens a page at the given URL and returns its HTML
function renderAt(path: string, pageComponent: Page) {
	page.url = new URL(path, 'http://localhost');
	const props = pagesWithData.has(pageComponent) ? { data: loaded, params: {} } : {};
	return render(pageComponent as Component<Record<string, unknown>>, { props }).body;
}

const pageContent = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));

// URL, page, and some text from the prototype that must be on it
const pages: [string, Page, string[]][] = [
		['/', Dashboard, ['Dashboard', 'Late purchase orders', 'Orders by status', 'Stock watch', 'Stock running low']],
		['/orders', Orders, ['All orders', 'ORD-1850', 'Northstar Ltd']],
		['/tasks', Tasks, ['Tasks &amp; exceptions', 'Open tasks (B2B first)', 'Check stock']],
		['/stock', Stock, ['Blank product inventory', '02 L W', 'Out of stock']],
		['/stock/inbound', Inbound, ['Purchase orders on the way', 'PO-101', 'HKN-58209']],
		['/organisations/hong-kong', HongKong, ['Purchase orders', 'PO-100002', 'Problems', 'Hong Kong operations']],
		['/organisations/printz', Printz, ['Production orders', 'PRZ-001847', 'Printer fault']],
		['/organisations/dhl', Dhl, ['Active shipments', 'DHL-INT-880', 'DHL Netherlands']]
];

describe('Control Tower pages', () => {
	it.each(pages)('renders %s', (path, pageComponent, mustContain) => {
		const html = renderAt(path, pageComponent);
		for (const text of mustContain) expect(html).toContain(text);
	});

	it('filters the orders with the search from the header', () => {
		const html = renderAt('/orders?q=Emma', Orders);
		expect(html).toContain('Results for');
		expect(html).toContain('ORD-1842');
		expect(html).not.toContain('ORD-1850');
	});

	it('lists B2B tasks before B2C tasks', () => {
		const html = renderAt('/tasks', Tasks);
		expect(html.indexOf('B2B')).toBeLessThan(html.indexOf('B2C'));
	});
});

describe('Review feedback', () => {
	it('shows the SKU, the current owner and the delay on the orders page', () => {
		const html = renderAt('/orders', Orders);
		expect(html).toContain('SKU');
		expect(html).toContain('03 M W');
		expect(html).toContain('Current owner');
		expect(html).not.toContain('Partner');
		const delayed = orders.find((order) => order.id === 'ORD-1845')!;
		expect(html).toContain(`+${delayed.delayDays} days delay`);
	});

	it('shows DHL parcels with their dimensions instead of a box size', () => {
		const html = renderAt('/organisations/dhl', Dhl);
		expect(html).toContain('60 × 40 × 40 cm · 24 kg');
		expect(html).not.toContain('Box');
		expect(renderAt('/stock/inbound', Inbound)).toContain('Dimensions');
		expect(formatParcel({ heightMm: 150, widthMm: 150, depthMm: 150, weightGrams: 450 })).toBe('15 × 15 × 15 cm · 0.45 kg');
	});

	it('shows purchase orders on the Hong Kong page, not stock', () => {
		const html = renderAt('/organisations/hong-kong', HongKong);
		expect(html).toContain('Purchase orders');
		expect(html).not.toContain('Stock availability');
	});

	it('removes a resolved task from the Tasks page, the Dashboard and the Problems box', () => {
		const task = tasks.find((t) => t.id === 1)!;
		const before = tasks.length;
		expect(renderAt('/tasks', Tasks)).toContain('Resolve');

		resolveTask(task.id);
		expect(tasks).toHaveLength(before - 1);
		expect(renderAt('/tasks', Tasks)).not.toContain(task.description);
		expect(renderAt('/tasks', Tasks)).toContain(`All · ${before - 1}`);
		expect(renderAt('/', Dashboard)).toContain(`View all ${before - 1} →`);
		expect(renderAt('/organisations/hong-kong', HongKong)).not.toContain(task.description);

		// Put the task back, so the other tests see the full list
		tasks.unshift(task);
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

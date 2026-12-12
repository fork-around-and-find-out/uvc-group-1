// US-031: sales summary per product on the dashboard
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import SalesTrends from '#lib/components/SalesTrends.svelte';
import {
	SALES_TRENDS_URL,
	formatAverage,
	formatTotal,
	loadSalesTrends,
	type SalesTrendsResult
} from '#lib/salesTrends.ts';
import { loaded as purchaseOrders } from './purchaseOrders.fixtures.ts';
import { loaded, trends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import { load } from './routes/+page.ts';

const renderCard = (result: SalesTrendsResult) => render(SalesTrends, { props: { result } }).body;
const renderDashboard = (salesTrends: SalesTrendsResult) =>
	render(Dashboard, { props: { data: { ...purchaseOrders, salesTrends }, params: {} } }).body;

// The table row of one product (its SKU is the tooltip of its name)
const rowOf = (html: string, sku: string) => {
	const start = html.lastIndexOf('<tr', html.indexOf(`title="${sku}"`));
	return html.slice(start, html.indexOf('</tr>', start));
};

// Each period cell of a product, as shown: "total average/unit"
const periodsOf = (html: string, sku: string) =>
	[...rowOf(html, sku).matchAll(/<strong>([\d,]+)<\/strong>[\s\S]*?<span class="avg">([^<]+)<\/span>/g)].map(
		(match) => `${match[1]} ${match[2]}`
	);

// The trend of a product, as shown: the colour and the text, with the arrow if it has one
const trendOf = (html: string, sku: string) => {
	const [, tone, pill] = rowOf(html, sku).match(/<span class="pill ([a-z]+)">([\s\S]*?)<\/td>/) ?? [];
	return `${tone}: ${pill?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}`;
};

// How many product rows the table shows
const rowCount = (html: string) => html.match(/<td title=/g)?.length ?? 0;

// The column headers of the table, in order
const headersOf = (html: string) => [...html.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map((match) => match[1]);

// A fetch that answers like the gateway does
const fakeFetch = (status: number, body: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

// The dashboard's load function only uses fetch from the load event
const loadWith = async (fetch: typeof globalThis.fetch) =>
	((await load({ fetch, url: new URL('http://localhost/') } as unknown as Parameters<typeof load>[0])) as { salesTrends: SalesTrendsResult }).salesTrends;

describe('Statistics are calculated automatically from recent orders', () => {
	it('loads the summary the webshop service calculated, through the gateway', async () => {
		const fetch = fakeFetch(200, { meta: {}, data: trends });

		const result = await loadSalesTrends(fetch);

		expect(SALES_TRENDS_URL).toMatch(/\/webshop\/reports\/sales-trends$/);
		expect(fetch).toHaveBeenCalledWith(SALES_TRENDS_URL);
		expect(result).toEqual(loaded);
	});

	it('loads it when the dashboard opens, without any input', async () => {
		expect(await loadWith(fakeFetch(200, { meta: {}, data: trends }))).toEqual(loaded);
		expect(renderDashboard(loaded)).toContain('Sales trends');
	});

	it('shows an error instead of the table when the webshop service answers with an error', async () => {
		const result = await loadSalesTrends(fakeFetch(502, { error: 'webshop-service is unavailable' }));
		expect(result.trends).toBeNull();
		expect(result.error).toContain('502');

		const html = renderDashboard(result);
		expect(html).toContain('Could not load the sales trends');
		expect(html).not.toContain('<table class="trend-table"');
	});

	it('shows an error when the gateway cannot be reached at all', async () => {
		const result = await loadSalesTrends(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
		expect(result).toEqual({ trends: null, error: 'The webshop service could not be reached.' });
	});
});

describe('A compact summary: one row per product', () => {
	it('has few columns: product, the three periods and the trend', () => {
		expect(headersOf(renderCard(loaded))).toEqual(['Product', 'Last 4 weeks', 'Last 3 months', 'Last 12 months', 'Trend']);
	});

	it('shows per period the total as a whole number and the average with 1 decimal', () => {
		const html = renderCard(loaded);
		expect(periodsOf(html, '02-L-W-01')).toEqual(['30 7.5/wk', '36 12.0/mo', '1,234 102.8/mo']);
		expect(periodsOf(html, '03-M-B-01')).toEqual(['8 2.0/wk', '30 10.0/mo', '520 43.3/mo']);
	});

	it('shows whether a product sells more or less than usual, with an arrow and a word', () => {
		const html = renderCard(loaded);
		expect(trendOf(html, '02-L-W-01')).toBe('ok: ↑ Up');
		expect(trendOf(html, '03-M-B-01')).toBe('danger: ↓ Down');
	});

	it('lists the most sold products first, by name', () => {
		const html = renderCard(loaded);
		expect(html).toContain('"Best Boss" mug');
		expect(html.indexOf('02-L-W-01')).toBeLessThan(html.indexOf('03-M-B-01'));
	});

	it('says so, without an arrow, when a product sold too little for a trend', () => {
		expect(trendOf(renderCard(loaded), '04-S-W-00')).toBe('neutral: Too few sales');
	});

	it('shows only the top 5, with a button to show all products', () => {
		const html = renderCard(loaded);
		expect(rowCount(html)).toBe(5);
		expect(html).toContain('Top 5 by units sold in the last 12 months');
		expect(html).toContain('Show all 12 products');
		// The 12th product, the teddy bear that didn't sell, is only in the full list
		expect(html).not.toContain('Teddy bear');
	});

	it('shows 0 and "No sales" for a product that did not sell', () => {
		const html = renderCard({ trends: { ...trends, products: trends.products.slice(-1) }, error: null });
		expect(periodsOf(html, '01-S-P-00')).toEqual(['0 0.0/wk', '0 0.0/mo', '0 0.0/mo']);
		expect(trendOf(html, '01-S-P-00')).toBe('neutral: No sales');
		// Nothing to hide with only one product
		expect(html).not.toContain('Show all');
	});

	it('has no period picker or week/month switch anymore', () => {
		const html = renderCard(loaded);
		expect(html).not.toContain('?period=');
		expect(html).not.toContain('chip');
	});

	it('says when there are no products yet', () => {
		expect(renderCard({ trends: { ...trends, products: [] }, error: null })).toContain('No products yet.');
	});

	it('formats totals and averages', () => {
		expect(formatTotal(1234)).toBe('1,234');
		expect(formatAverage(2.75)).toBe('2.8');
		expect(formatAverage(3)).toBe('3.0');
	});
});
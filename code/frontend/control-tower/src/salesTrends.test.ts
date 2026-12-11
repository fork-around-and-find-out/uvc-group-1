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
import { loaded, trends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import { load } from './routes/+page.ts';

const renderCard = (result: SalesTrendsResult) => render(SalesTrends, { props: { result } }).body;
const renderDashboard = (data: SalesTrendsResult) => render(Dashboard, { props: { data, params: {} } }).body;

// The numbers in the table row of one product, as shown: total and average for each period
const numbersOf = (html: string, sku: string) => {
	const start = html.lastIndexOf('<tr', html.indexOf(sku));
	const row = html.slice(start, html.indexOf('</tr>', start));
	return [...row.matchAll(/<td class="num[^"]*">(?:<strong>)?([\d.,]+)/g)].map((match) => match[1]);
};

// The column headers of the table, in order
const headersOf = (html: string) => [...html.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map((match) => match[1]);

// A fetch that answers like the gateway does
const fakeFetch = (status: number, body: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

// The dashboard's load function only uses fetch from the load event
const loadWith = async (fetch: typeof globalThis.fetch) =>
	(await load({ fetch, url: new URL('http://localhost/') } as unknown as Parameters<typeof load>[0])) as SalesTrendsResult;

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

describe('Total and average per product for the last 4 weeks, 3 months and 12 months', () => {
	it('has one column group per period, each with a total and an average', () => {
		expect(headersOf(renderCard(loaded))).toEqual([
			'Product',
			'Last 4 weeks',
			'Last 3 months',
			'Last 12 months',
			'Total',
			'Per week',
			'Total',
			'Per month',
			'Total',
			'Per month'
		]);
	});

	it('shows one row per product: totals as whole numbers, averages with 1 decimal', () => {
		const html = renderCard(loaded);
		expect(numbersOf(html, '02-L-W-01')).toEqual(['11', '2.8', '36', '12.0', '1,234', '102.8']);
		expect(numbersOf(html, '03-M-B-01')).toEqual(['8', '2.0', '30', '10.0', '95', '7.9']);
	});

	it('shows 0 for a product that did not sell', () => {
		expect(numbersOf(renderCard(loaded), '01-S-P-00')).toEqual(['0', '0.0', '0', '0.0', '0', '0.0']);
	});

	it('lists every product with its name, best sellers first', () => {
		const html = renderCard(loaded);
		expect(html).toContain('"Best Boss" mug');
		expect(html.indexOf('02-L-W-01')).toBeLessThan(html.indexOf('03-M-B-01'));
		expect(html.indexOf('03-M-B-01')).toBeLessThan(html.indexOf('01-S-P-00'));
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

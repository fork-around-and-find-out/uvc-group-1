// US-031: sales trends per product on the dashboard
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ url: new URL('http://localhost/') }));
vi.mock('$app/state', () => ({ page }));

import SalesTrends from '#lib/components/SalesTrends.svelte';
import {
	SALES_TRENDS_URL,
	loadSalesTrends,
	monthLabel,
	parsePeriod,
	weekLabel,
	type SalesTrendsResult
} from '#lib/salesTrends.ts';
import { loaded, trends } from './salesTrends.fixtures.ts';
import Dashboard from './routes/+page.svelte';
import { load } from './routes/+page.ts';

const renderCard = (result: SalesTrendsResult, view = 'week') => render(SalesTrends, { props: { result, view } }).body;
const renderDashboard = (data: SalesTrendsResult) => render(Dashboard, { props: { data, params: {} } }).body;

// The numbers in the table row of one product: one per week or month, then the total
const numbersOf = (html: string, sku: string) => {
	const start = html.lastIndexOf('<tr', html.indexOf(sku));
	const row = html.slice(start, html.indexOf('</tr>', start));
	return [...row.matchAll(/<td class="num">(?:<strong>)?(\d+)/g)].map((match) => Number(match[1]));
};

// The column headers of the table
const headersOf = (html: string) => [...html.matchAll(/<th class="num">([^<]+)<\/th>/g)].map((match) => match[1]);

// A fetch that answers like the gateway does
const fakeFetch = (status: number, body: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

// The dashboard's load function only uses fetch and url from the load event
const loadAt = async (path: string, fetch: typeof globalThis.fetch) =>
	(await load({ fetch, url: new URL(path, 'http://localhost') } as unknown as Parameters<typeof load>[0])) as SalesTrendsResult;

describe('Statistics are calculated automatically from recent orders', () => {
	it('loads the trends the webshop service calculated, through the gateway', async () => {
		const fetch = fakeFetch(200, { meta: {}, data: trends });

		const result = await loadSalesTrends(fetch, '4w');

		expect(SALES_TRENDS_URL).toMatch(/\/webshop\/reports\/sales-trends$/);
		expect(fetch).toHaveBeenCalledWith(`${SALES_TRENDS_URL}?period=4w`);
		expect(result).toEqual(loaded);
	});

	it('loads them when the dashboard opens, without any input', async () => {
		const fetch = fakeFetch(200, { meta: {}, data: trends });
		expect(await loadAt('/', fetch)).toEqual(loaded);
		expect(renderDashboard(loaded)).toContain('Sales trends');
	});

	it('shows an error instead of the table when the webshop service answers with an error', async () => {
		const result = await loadSalesTrends(fakeFetch(502, { error: 'webshop-service is unavailable' }), '4w');
		expect(result.trends).toBeNull();
		expect(result.error).toContain('502');

		const html = renderDashboard(result);
		expect(html).toContain('Could not load the sales trends');
		expect(html).not.toContain('<table class="trend-table"');
	});

	it('shows an error when the gateway cannot be reached at all', async () => {
		const result = await loadSalesTrends(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))), '3m');
		expect(result).toEqual({ period: '3m', trends: null, error: 'The webshop service could not be reached.' });
	});
});

describe('Units sold per product per week and per month', () => {
	it('shows a column per week with the units sold, and the total', () => {
		const html = renderCard(loaded);
		expect(headersOf(html)).toEqual(['16 Nov', '23 Nov', '30 Nov', '7 Dec', 'Total']);
		expect(numbersOf(html, '02-L-W-01')).toEqual([3, 3, 0, 6, 12]);
		expect(numbersOf(html, '03-M-B-01')).toEqual([5, 4, 2, 0, 11]);
	});

	it('shows a column per month when "Per month" is chosen', () => {
		const html = renderCard(loaded, 'month');
		expect(headersOf(html)).toEqual(['Nov 2026', 'Dec 2026', 'Total']);
		expect(numbersOf(html, '02-L-W-01')).toEqual([6, 6, 12]);
		expect(numbersOf(html, '03-M-B-01')).toEqual([9, 2, 11]);
	});

	it('lists every product with its name, best sellers first, also products that did not sell', () => {
		const html = renderCard(loaded);
		expect(html).toContain('"Best Boss" mug');
		expect(html.indexOf('02-L-W-01')).toBeLessThan(html.indexOf('03-M-B-01'));
		expect(numbersOf(html, '01-S-P-00')).toEqual([0, 0, 0, 0, 0]);
	});

	it('has a choice between per week and per month', () => {
		const html = renderCard(loaded);
		expect(html).toContain('Per week');
		expect(html).toContain('Per month');
	});

	it('formats weeks and months', () => {
		expect(weekLabel('2026-12-07')).toBe('7 Dec');
		expect(monthLabel('2027-01')).toBe('Jan 2027');
	});
});

describe('Choosing the period shown', () => {
	it('offers the last 4 weeks, the last 3 months and the last 12 months', () => {
		const html = renderCard(loaded);
		for (const [period, label] of [['4w', 'Last 4 weeks'], ['3m', 'Last 3 months'], ['12m', 'Last 12 months']]) {
			expect(html).toMatch(new RegExp(`href="\\?period=${period}"[^>]*>\\s*${label}`));
		}
	});

	it('marks the period that is shown', () => {
		const html = renderCard({ ...loaded, period: '3m' });
		expect(html).toMatch(/class="chip active"[^>]*aria-current="page"[^>]*href="\?period=3m"/);
		expect(html.match(/aria-current="page"/g)).toHaveLength(1);
	});

	it('loads the chosen period', async () => {
		for (const period of ['4w', '3m', '12m'] as const) {
			const fetch = fakeFetch(200, { meta: {}, data: { ...trends, period } });
			const result = await loadAt(`/?period=${period}`, fetch);
			expect(fetch).toHaveBeenCalledWith(`${SALES_TRENDS_URL}?period=${period}`);
			expect(result.period).toBe(period);
		}
	});

	it('shows the last 4 weeks when no period or an unknown one is chosen', async () => {
		expect(parsePeriod(null)).toBe('4w');
		expect(parsePeriod('1y')).toBe('4w');
		const fetch = fakeFetch(200, { meta: {}, data: trends });
		await loadAt('/?period=1y', fetch);
		expect(fetch).toHaveBeenCalledWith(`${SALES_TRENDS_URL}?period=4w`);
	});
});

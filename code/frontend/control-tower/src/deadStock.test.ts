// US-032: the dead stock on the Dashboard, the products in stock that haven't sold within a set period
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import type { ApiStockItem } from '#lib/api.ts';
import DeadStock from '#lib/components/DeadStock.svelte';
import { deadStock, parseDays } from '#lib/deadStock.ts';
import { loaded, trends } from './salesTrends.fixtures.ts';

// The sales trends were calculated on 9 Dec 2026 at noon, so 90 days back is 10 Sep
const item = (sku: string, quantity: number): ApiStockItem => ({ sku, quantity, threshold: 0 });
const stock = [
	item('02-L-W-01', 50), // last sold 8 Dec
	item('03-M-B-01', 62), // last sold 1 Aug
	item('01-S-P-00', 25000), // didn't sell in the last 12 months
	item('04-S-W-00', 300), // last sold 9 Nov
	item('99-X-X-00', 7), // the webshop doesn't have it
	item('06-S-W-00', 0) // last sold 9 Sep, but none left
];

const skus = (days: number) => deadStock(stock, trends, days).map((row) => row.sku);

describe('Dead stock', () => {
	it('lists the products in stock that did not sell in the period, the most stock first', () => {
		expect(skus(90)).toEqual(['01-S-P-00', '03-M-B-01', '99-X-X-00']);
	});

	it('shows the SKU, product name, quantity in stock and date of last sale', () => {
		const rows = deadStock(stock, trends, 90);
		expect(rows[0]).toEqual({ sku: '01-S-P-00', title: 'Teddy bear · Small · Pink', quantity: 25000, lastSoldAt: null });
		expect(rows[1]).toEqual({ sku: '03-M-B-01', title: '"Give Me Chocolate" shirt', quantity: 62, lastSoldAt: '2026-08-01T09:00:00.000Z' });
		expect(rows[2].title).toBeNull();
	});

	it('follows the period that is set', () => {
		expect(skus(20)).toEqual(['01-S-P-00', '04-S-W-00', '03-M-B-01', '99-X-X-00']);
		expect(skus(365)).toEqual(['01-S-P-00', '99-X-X-00']);
	});

	it('leaves out products with nothing in stock, as they take up no space', () => {
		expect(skus(365)).not.toContain('06-S-W-00');
		expect(skus(1)).not.toContain('06-S-W-00');
	});

	it('accepts only a whole number of days from 1 to 365 as the period', () => {
		expect(parseDays(90)).toBe(90);
		expect(parseDays(1)).toBe(1);
		expect(parseDays(365)).toBe(365);
		for (const wrong of [0, -5, 366, 1.5, null, undefined]) expect(parseDays(wrong)).toBeNull();
	});
});

describe('Dead stock card on the Dashboard', () => {
	it('starts at 90 days and shows the list with the last sale', () => {
		const html = render(DeadStock, { props: { stock, stockFailed: false, sales: loaded } }).body;
		expect(html).toContain('Dead stock');
		expect(html).toContain('3 products');
		expect(html).toContain('value="90"');
		expect(html).toContain('Teddy bear · Small · Pink');
		expect(html).toContain('25,000');
		expect(html).toContain('Not in the last 12 months');
		expect(html).toContain('01 Aug 2026');
		expect(html).not.toContain('"Best Boss" mug');
	});

	it('says so when every product in stock sold in the period', () => {
		const html = render(DeadStock, { props: { stock: [item('02-L-W-01', 50)], stockFailed: false, sales: loaded } }).body;
		expect(html).toContain('Every product in stock sold in the last 90 days.');
	});

	it('says why it is empty when the sales or the stock could not be loaded', () => {
		const noSales = { trends: null, error: 'The webshop service could not be reached.' };
		expect(render(DeadStock, { props: { stock, stockFailed: false, sales: noSales } }).body).toContain(
			"Could not load the sales, so the dead stock can't be shown."
		);
		expect(render(DeadStock, { props: { stock: [], stockFailed: true, sales: loaded } }).body).toContain(
			'The stock could not be loaded'
		);
	});
});

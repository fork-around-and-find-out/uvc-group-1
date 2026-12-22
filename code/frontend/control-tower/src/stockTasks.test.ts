// A task for each product whose stock went to or below its re-order threshold, on the Stock page
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

// The pages read the current URL from SvelteKit's `page`; in the tests we set it ourselves
const page = vi.hoisted(() => ({ url: new URL('http://localhost/stock') }));
vi.mock('$app/state', () => ({ page }));

import { API_URL, deleteStockTask, type ApiStockTask } from '#lib/api.ts';
import { stockTaskText } from '#lib/stock.ts';
import { load } from './routes/stock/+page.ts';
import Stock from './routes/stock/+page.svelte';

const tasks: ApiStockTask[] = [
	{ id: 1, sku: '02-L-W-00', quantity: 150, threshold: 150, purchaseOrderId: 12, createdAt: '2026-12-16T10:00:00.000Z' },
	{ id: 2, sku: '03-M-B-01', quantity: 62, threshold: 3340, purchaseOrderId: null, createdAt: '2026-12-16T11:00:00.000Z' }
];

// The API gateway with these answers by path; anything else is a 404
const fakeGateway = (answers: Record<string, unknown>) =>
	vi.fn(async (url: string | URL | Request) => {
		const data = answers[String(url).replace(API_URL, '')];
		if (data === undefined) return new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 });
		return new Response(JSON.stringify({ meta: {}, data }), { status: 200 });
	});

const stockPage = async (answers: Record<string, unknown>) => {
	const data = await load({ fetch: fakeGateway(answers) as unknown as typeof fetch });
	return render(Stock, { props: { data } }).body;
};

describe('stock tasks', () => {
	it('show the new quantity, the threshold and the purchase order that refills it', () => {
		expect(stockTaskText(tasks[0])).toBe('Stock went to 150, at or below its re-order threshold of 150. PO-12 refills it.');
		expect(stockTaskText(tasks[1])).toBe(
			'Stock went to 62, at or below its re-order threshold of 3340. No purchase order refills it yet.'
		);
	});

	it('are on the Stock page, with the product name when the webshop has it', async () => {
		const html = await stockPage({
			'/control-tower/stock': [{ sku: '02-L-W-00', quantity: 150, threshold: 150 }],
			'/webshop/products': [{ sku: '02-L-W-00', title: 'Mug · Large · White' }],
			'/control-tower/stock-tasks': tasks
		});

		expect(html).toContain('Stock tasks');
		expect(html).toContain('2 open');
		expect(html).toContain('02-L-W-00 · Mug · Large · White');
		expect(html).toContain('PO-12 refills it.');
		expect(html).toContain('No purchase order refills it yet.');
	});

	it('leave the Stock page working when they cannot be loaded', async () => {
		const html = await stockPage({ '/control-tower/stock': [{ sku: '02-L-W-00', quantity: 400, threshold: 150 }] });

		expect(html).toContain('Blank product inventory');
		expect(html).toContain('No product went to or below its re-order threshold.');
	});

	it('are resolved by deleting them, and one that is already gone is fine too', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ data: tasks[0] }), { status: 200 }));
		await deleteStockTask(1, fetchFn);
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/control-tower/stock-tasks/1`, { method: 'DELETE' });

		const gone = vi.fn(async () => new Response(null, { status: 404 }));
		await expect(deleteStockTask(1, gone)).resolves.toBeUndefined();
	});
});
// The estimated delivery time on the checkout page (the page where the order is created): per product,
// from the quantity ordered and the warehouse's stock, which is asked for when the checkout opens.
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The product page uses SvelteKit's `goto` (navigation); in the tests we fake it
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

import { API_URL, STOCK_TIMEOUT_MS } from '#lib/api.ts';
import { addToCart, cart, cartQuantityOf, changeQuantity, emptyCart } from '#lib/cart.svelte.ts';
import { RESTOCK_DAYS, STANDARD_WORKING_DAYS, estimateDelivery, formatDeliveryDate } from '#lib/delivery.ts';
import { MAX_QUANTITY, type Product } from '#lib/sampleData.ts';
import { shortageOf } from '#lib/stock.ts';
import Checkout from './routes/checkout/+page.svelte';
import { load as loadCheckout } from './routes/checkout/+page.ts';
import ProductPage from './routes/products/[sku]/+page.svelte';

// Products as the webshop-service returns them (from its seed)
const mug: Product = { sku: '02-L-W-00', title: 'Mug · Large · White', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, customizable: true };
const teddyBear: Product = { sku: '01-S-P-01', title: '"Best Friends Forever" teddy bear', summary: 'A pink teddy bear in a ready-made "Best Friends Forever" shirt.', priceCents: 1700, customizable: false };

// Wednesday 9 December 2026, noon in CET
const WEDNESDAY = new Date('2026-12-09T12:00:00+01:00');
// The calendar date of an estimate, e.g. '2026-12-16'
const dayOf = (estimate: { date: Date }) => estimate.date.toISOString().slice(0, 10);

beforeEach(() => emptyCart());

describe('Estimating the delivery time', () => {
	it('uses the standard legs of 5 working days and 15 days restocking from Hong Kong', () => {
		expect(STANDARD_WORKING_DAYS).toBe(5);
		expect(RESTOCK_DAYS).toBe(15); // 14 days plus 1 day processing in Hong Kong
	});

	it('takes 5 working days when the stock covers the quantity', () => {
		expect(estimateDelivery(1, 40, WEDNESDAY)).toEqual({ date: new Date('2026-12-16'), includesRestock: false });
		// Exactly as many as the warehouse has is still covered
		expect(estimateDelivery(40, 40, WEDNESDAY)).toEqual({ date: new Date('2026-12-16'), includesRestock: false });
	});

	it('adds the Hong Kong restocking time when the stock does not cover the quantity', () => {
		// 9 Dec + 15 days = Thursday 24 Dec, then 5 working days
		expect(estimateDelivery(41, 40, WEDNESDAY)).toEqual({ date: new Date('2026-12-31'), includesRestock: true });
		expect(estimateDelivery(1, 0, WEDNESDAY)).toEqual({ date: new Date('2026-12-31'), includesRestock: true });
	});

	it('adds the restocking time when the stock is unknown, so it never promises too early a date', () => {
		expect(estimateDelivery(1, null, WEDNESDAY)).toEqual({ date: new Date('2026-12-31'), includesRestock: true });
	});

	it('only counts Monday to Friday as working days', () => {
		// Ordered on Friday, Saturday or Sunday: the next Friday
		for (const date of ['2026-12-11', '2026-12-12', '2026-12-13']) {
			expect(dayOf(estimateDelivery(1, 40, new Date(`${date}T12:00:00+01:00`)))).toBe('2026-12-18');
		}
	});

	it('counts the restocking time in calendar days, as shipping goes on through the weekend', () => {
		// Friday 11 Dec + 15 days = Saturday 26 Dec, then 5 working days: Friday 1 Jan
		expect(dayOf(estimateDelivery(41, 40, new Date('2026-12-11T12:00:00+01:00')))).toBe('2027-01-01');
	});

	it('counts from the date in CET, also just after midnight and in summer time', () => {
		// Sunday 23:30 UTC is already Monday 00:30 in CET
		expect(dayOf(estimateDelivery(1, 40, new Date('2026-12-13T23:30:00Z')))).toBe('2026-12-21');
		// Sunday 22:30 UTC is already Monday 00:30 in CEST
		expect(dayOf(estimateDelivery(1, 40, new Date('2026-07-05T22:30:00Z')))).toBe('2026-07-13');
	});

	it('shows the date in English', () => {
		expect(formatDeliveryDate(new Date('2026-12-16'))).toMatch(/^Wednesday,? 16 December 2026$/);
	});
});

describe('The quantity in the cart', () => {
	it('changes to any whole number from 1 to the maximum, and ignores anything else', () => {
		addToCart({ product: mug, quantity: 2, text: '', textColour: 'Black' });
		changeQuantity(0, 41);
		expect(cart[0].quantity).toBe(41);
		changeQuantity(0, MAX_QUANTITY);
		expect(cart[0].quantity).toBe(MAX_QUANTITY);

		// An emptied field (NaN), 0, a fraction or more than the maximum leave the quantity as it was
		for (const quantity of [NaN, 0, -1, 2.5, MAX_QUANTITY + 1]) changeQuantity(0, quantity);
		expect(cart[0].quantity).toBe(MAX_QUANTITY);
	});

	it('adds up items of the same product, as they share the warehouse stock', () => {
		addToCart({ product: mug, quantity: 30, text: 'Anna', textColour: 'Black' });
		addToCart({ product: teddyBear, quantity: 1, text: '', textColour: 'Black' });
		addToCart({ product: mug, quantity: 20, text: 'Ben', textColour: 'Pink' });
		expect(cartQuantityOf(mug.sku)).toBe(50);
		expect(cartQuantityOf(teddyBear.sku)).toBe(1);
		expect(cartQuantityOf('03-M-W-00')).toBe(0);
	});
});

// A fake fetch that stands in for the API gateway: each path (e.g. '/warehouse/stock') gets its own answer,
// any other path a 404, like the services give for something they don't have
function fakeGateway(answers: Record<string, (init?: RequestInit) => Response | Promise<Response>>) {
	return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const answer = answers[String(input).slice(API_URL.length)];
		return answer ? answer(init) : Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 });
	});
}
const answerWith = (data: unknown) => () => Response.json({ meta: {}, data });
const answerStatus = (status: number) => () => Response.json({ error: { message: 'Failed' } }, { status });
const unreachable = () => {
	throw new TypeError('Failed to fetch');
};
// Never answers; like a real fetch it gives up when the request is cancelled (e.g. by its time limit)
const noAnswer = (init?: RequestInit) =>
	new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)));

// Stands in for the warehouse request's time limit (AbortSignal.timeout), so a test can make it run out
// straight away instead of waiting for it
function fakeStockTimeLimit() {
	const controller = new AbortController();
	const timeLimit = { ms: 0, runOut: () => controller.abort(new DOMException('The operation timed out', 'TimeoutError')) };
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
		timeLimit.ms = ms;
		return controller.signal;
	});
	return timeLimit;
}

// What the warehouse has: 40 white mugs, 5 "Best Friends Forever" teddy bears, and an item the webshop doesn't sell
const warehouseStock = [
	{ sku: '02-L-W-00', quantity: 40, threshold: 10 },
	{ sku: '01-S-P-01', quantity: 5, threshold: 2 },
	{ sku: 'WH-ITEM-001', quantity: 25, threshold: 10 }
];

const openCheckout = (fetch: typeof globalThis.fetch) => loadCheckout({ fetch } as unknown as Parameters<typeof loadCheckout>[0]);
const renderCheckout = (data: Awaited<ReturnType<typeof openCheckout>>) => render(Checkout, { props: { data } }).body;
const countOf = (text: string, html: string) => html.split(text).length - 1;

describe('The checkout page', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(WEDNESDAY);
		// The load logs it when the warehouse doesn't answer; keep that out of the test output
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('asks the warehouse for its stock when it opens', async () => {
		const fetch = fakeGateway({ '/warehouse/stock': answerWith(warehouseStock) });
		const { stockOf } = await openCheckout(fetch);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch).toHaveBeenCalledWith(`${API_URL}/warehouse/stock`, { signal: expect.any(AbortSignal) });
		expect(stockOf!('02-L-W-00')).toBe(40);
		// A product the warehouse doesn't list has none in stock
		expect(stockOf!('03-M-W-00')).toBe(0);
	});

	it('still opens when the warehouse cannot be reached or does not answer in time', async () => {
		for (const warehouse of [answerStatus(502), unreachable]) {
			expect(await openCheckout(fakeGateway({ '/warehouse/stock': warehouse }))).toEqual({ stockOf: null });
		}

		const timeLimit = fakeStockTimeLimit();
		const opening = openCheckout(fakeGateway({ '/warehouse/stock': noAnswer }));
		timeLimit.runOut();
		expect(await opening).toEqual({ stockOf: null });
		expect(timeLimit.ms).toBe(STOCK_TIMEOUT_MS);
	});

	it('shows the delivery time of each product, from its quantity and the stock', async () => {
		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		addToCart({ product: teddyBear, quantity: 6, text: '', textColour: 'Black' });
		const html = renderCheckout(await openCheckout(fakeGateway({ '/warehouse/stock': answerWith(warehouseStock) })));

		// 2 of 40 mugs: in stock, 5 working days
		expect(html).toContain('Estimated delivery: Wednesday, 16 December 2026');
		// 6 teddy bears with 5 in stock: restocking first
		expect(html).toContain('Estimated delivery: Thursday, 31 December 2026');
		expect(html).toContain('We have 5 in stock, so this includes 15 days restocking from our supplier in Hong Kong');
		expect(countOf('Estimated delivery:', html)).toBe(2);
	});

	it('includes restocking when the stock is unknown, and says why', async () => {
		addToCart({ product: mug, quantity: 1, text: '', textColour: 'Black' });
		const html = renderCheckout(await openCheckout(fakeGateway({ '/warehouse/stock': unreachable })));
		expect(html).toContain('Estimated delivery: Thursday, 31 December 2026');
		expect(html).toContain('We couldn’t check our stock, so this includes 15 days restocking');
	});

	it('recalculates the delivery time straight away when the quantity changes, without asking the warehouse again', async () => {
		addToCart({ product: mug, quantity: 2, text: '', textColour: 'Black' });
		const fetch = fakeGateway({ '/warehouse/stock': answerWith(warehouseStock) });
		const data = await openCheckout(fetch);
		expect(renderCheckout(data)).toContain('16 December 2026');

		changeQuantity(0, 41);
		let html = renderCheckout(data);
		expect(html).toMatch(/<input type="number" value="41"/);
		expect(html).toContain('31 December 2026');
		expect(html).toContain('€738.00'); // 41 × €18.00

		changeQuantity(0, 40);
		html = renderCheckout(data);
		expect(html).toContain('16 December 2026');
		expect(html).not.toContain('restocking');
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('lets the customer change each quantity, from 1 up to the maximum', () => {
		addToCart({ product: mug, quantity: 2, text: '', textColour: 'Black' });
		const html = renderCheckout({ stockOf: () => 40 });
		expect(html).toMatch(new RegExp(`<input type="number" value="2" min="1" max="${MAX_QUANTITY}" required`));
	});

	it('counts items of the same product together against the stock', () => {
		// 30 + 20 mugs with 40 in stock: both need restocking; the teddy bear doesn't
		addToCart({ product: mug, quantity: 30, text: 'Anna', textColour: 'Black' });
		addToCart({ product: mug, quantity: 20, text: 'Ben', textColour: 'Pink' });
		addToCart({ product: teddyBear, quantity: 1, text: '', textColour: 'Black' });
		const stock: Record<string, number> = { '02-L-W-00': 40, '01-S-P-01': 5 };
		const html = renderCheckout({ stockOf: (sku: string) => stock[sku] ?? 0 });
		expect(countOf('31 December 2026', html)).toBe(2);
		expect(countOf('16 December 2026', html)).toBe(1);
	});
});

describe('The product page', () => {
	it('does not show a delivery time, only the stock', () => {
		const html = render(ProductPage, { props: { data: { product: mug, quantity: 40 } } }).body;
		expect(html).toContain('40 in stock');
		expect(html).not.toMatch(/deliver/i);
	});

	it('only points to the checkout for the delivery date when the product has to be restocked', () => {
		const html = render(ProductPage, { props: { data: { product: teddyBear, quantity: 0 } } }).body;
		expect(html).toContain('You’ll see the delivery date at checkout.');
		expect(html).not.toContain('Estimated delivery');
	});

	it('agrees with the checkout on when a product has to be restocked', () => {
		for (const inStock of [0, 1, 5, 62, 40000]) {
			for (const ordered of [1, 5, 6, 62, 63, 40000, 40001]) {
				const restockNote = shortageOf(inStock, ordered) !== null;
				expect(estimateDelivery(ordered, inStock, WEDNESDAY).includesRestock, `${ordered} ordered, ${inStock} in stock`).toBe(restockNote);
			}
		}
	});
});

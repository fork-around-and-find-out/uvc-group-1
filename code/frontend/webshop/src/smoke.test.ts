// Smoke tests: every page renders without crashing and shows its main parts.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The pages use SvelteKit's `page` (current URL) and `goto` (navigation); in the tests we fake them
const page = vi.hoisted(() => ({ url: new URL('http://localhost/'), status: 404, error: { message: 'Not found' } }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

import { API_URL, DEMO_CUSTOMER_ID, STOCK_TIMEOUT_MS, placeOrder } from '#lib/api.ts';
import { addToCart, cart, cartAsOrderParts, cartTotalCents, emptyCart, removeFromCart } from '#lib/cart.svelte.ts';
import { MAX_QUANTITY, orders, paymentMethods, type Product } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import ErrorPage from './routes/+error.svelte';
import Shop from './routes/+page.svelte';
import { load as loadShop } from './routes/+page.ts';
import ProductPage from './routes/products/[sku]/+page.svelte';
import RestockNote from '#lib/components/RestockNote.svelte';
import { shortageOf } from '#lib/stock.ts';
import { load as loadProduct } from './routes/products/[sku]/+page.ts';
import Cart from './routes/cart/+page.svelte';
import Checkout from './routes/checkout/+page.svelte';
import Login from './routes/login/+page.svelte';
import Register from './routes/register/+page.svelte';
import MyOrders from './routes/orders/+page.svelte';
import { load as loadOrder } from './routes/orders/[id]/+layout.ts';
import OrderPage from './routes/orders/[id]/+page.svelte';
import ReturnPage from './routes/orders/[id]/return/+page.svelte';
import ReturnConfirmation from './routes/orders/[id]/return/confirmation/+page.svelte';

// Products as the webshop-service returns them (from its seed): a blank to personalise and two ready-made designs
const mug: Product = { sku: '02-L-W-00', title: 'Mug · Large · White', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, customizable: true };
const teddyBear: Product = { sku: '01-S-P-01', title: '"Best Friends Forever" teddy bear', summary: 'A pink teddy bear in a ready-made "Best Friends Forever" shirt.', priceCents: 1700, customizable: false };
const bossMug: Product = { sku: '02-L-W-01', title: '"Best Boss" mug', summary: 'A white 330 ml mug with a ready-made "Best Boss" print.', priceCents: 1600, customizable: false };
const products = [mug, teddyBear, bossMug];

const delayedOrder = orders.find((o) => o.id === 'ORD-1842')!;
const deliveredOrder = orders.find((o) => o.id === 'ORD-5530')!;

beforeEach(() => emptyCart());

describe('Webshop pages', () => {
	it('renders the shop with all products and their stock', () => {
		const quantities = { ...Object.fromEntries(products.map((p) => [p.sku, 0])), '02-L-W-00': 40000, '01-S-P-01': null };
		const html = render(Shop, { props: { data: { products, quantities, loadFailed: false } } }).body;
		expect(html).toContain('Shop');
		for (const product of products) expect(html).toContain(product.sku);
		expect(html).toContain('40,000 in stock');
		expect(html).toContain('Out of stock');
		expect(html).not.toMatch(/>0 in stock</);
		expect(html).toContain('Stock unknown');
	});

	it('tells the customer when the products could not be loaded', () => {
		const html = render(Shop, { props: { data: { products: [], quantities: {}, loadFailed: true } } }).body;
		expect(html).toContain('We couldn’t load the products');
	});

	it('renders a product page with its stock and the personalisation form', () => {
		const html = render(ProductPage, { props: { data: { product: mug, quantity: 40000 } } }).body;
		expect(html).toContain('Mug · Large · White');
		expect(html).toContain('40,000 in stock');
		expect(html).toContain('Your text');
		expect(html).toContain('Add to cart');
	});

	it('renders the empty cart, and the cart with an item and the totals', () => {
		expect(render(Cart).body).toContain('Your cart is empty');

		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		const html = render(Cart).body;
		expect(html).toContain('Best mum');
		expect(html).toContain('€36.00'); // 2 × €18.00
		expect(html).toContain('€40.95'); // + €4.95 delivery
		expect(html).toContain('href="/checkout"');
	});

	it('lets businesses order large quantities', () => {
		const html = render(ProductPage, { props: { data: { product: mug, quantity: 0 } } }).body;
		expect(MAX_QUANTITY).toBe(100000);
		expect(html).toContain(`max="${MAX_QUANTITY}"`);
	});

	it('places the cart as one order: personalised products with their colour, size and text, ready-made ones without', async () => {
		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		addToCart({ product: bossMug, quantity: 1, text: '', textColour: 'Black' });
		const parts = cartAsOrderParts();
		expect(parts).toEqual([
			{ sku: '02-L-W-00', quantity: 2, customization: { color: 'pink', size: 'L', text: 'Best mum' } },
			{ sku: '02-L-W-01', quantity: 1 }
		]);

		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ data: { id: 7, estimatedDelivery: '2026-12-17T00:00:00.000Z' } }), { status: 201 }));
		const order = { customerId: DEMO_CUSTOMER_ID, paymentMethod: 'wero', parts };
		await expect(placeOrder(order, fetchFn)).resolves.toMatchObject({ id: 7 });
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/webshop/orders/place`, expect.objectContaining({ method: 'POST', body: JSON.stringify(order) }));

		// A refused order shows the webshop-service's own message
		const refused = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Product not found' } }), { status: 404 }));
		await expect(placeOrder(order, refused)).rejects.toThrow('Product not found');
	});

	it('asks for the address and payment method at checkout before the order can be placed', () => {
		expect(render(Checkout, { props: { data: { stockOf: null } } }).body).toContain('Your cart is empty');

		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		const html = render(Checkout, { props: { data: { stockOf: null } } }).body;
		for (const field of ['Full name', 'Street and house number', 'Postcode', 'City', 'Country']) expect(html).toContain(field);
		for (const method of paymentMethods) expect(html).toContain(method.label);
		expect(html).toContain('Place order');
		expect(html).toContain('€40.95');

		// Every address field and the payment method are required, so the browser won't submit without them
		for (const name of ['name', 'street', 'postcode', 'city', 'country', 'paymentMethod']) {
			expect(html).toMatch(new RegExp(`name="${name}"[^>]*required`));
		}
	});

	it('renders the log in and register pages', () => {
		expect(render(Login).body).toContain('Log in');
		const html = render(Register).body;
		expect(html).toContain('Consumer');
		expect(html).toContain('Business');
	});

	it('renders My orders', () => {
		const html = render(MyOrders).body;
		expect(html).toContain('ORD-1842');
		expect(html).toContain('ORD-5530');
	});

	it('renders a delayed order with its progress, delay message and summary', () => {
		const html = render(OrderPage, { props: { data: { order: delayedOrder } } }).body;
		expect(html).toContain('My order · ORD-1842');
		expect(html).toContain('Your gift is taking a little longer');
		expect(html).toContain('DHL-728401842');
		expect(html).toContain('€22.95');
		expect(html).toContain('Return an item');
	});

	it('renders the return form and its confirmation', () => {
		const form = render(ReturnPage, { props: { data: { order: deliveredOrder } } }).body;
		expect(form).toContain('Reason for return');
		expect(form).toContain('Wrong product / wrong photo');

		page.url = new URL('http://localhost/orders/ORD-5530/return/confirmation?reason=Damaged');
		const confirmation = render(ReturnConfirmation, { props: { data: { order: deliveredOrder } } }).body;
		expect(confirmation).toContain('Return confirmation');
		expect(confirmation).toContain('ORD-5530 · Damaged');
	});

	it('renders the error page', () => {
		page.status = 404;
		expect(render(ErrorPage).body).toContain('Page not found');
		page.status = 500;
		expect(render(ErrorPage).body).toContain('Something went wrong');
	});

	it('renders the header with the number of items in the cart', () => {
		addToCart({ product: mug, quantity: 3, text: '', textColour: 'Black' });
		const children = createRawSnippet(() => ({ render: () => '<p>page content</p>' }));
		const html = render(Layout, { props: { children } }).body;
		expect(html).toContain('Cart (3)');
		expect(html).toContain('page content');
	});
});

describe('Ordering more than the warehouse has', () => {
	// The note on a product page, for what the warehouse has and the quantity the customer chose
	const noteFor = (inStock: number | null, ordered: number | null, inCart = 0) =>
		render(RestockNote, { props: { inStock, ordered, inCart } }).body.replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ').trim();

	it('knows when the warehouse has too few for the quantity ordered', () => {
		expect(shortageOf(0, 1)).toBe('out of stock');
		expect(shortageOf(0, null)).toBe('out of stock');
		expect(shortageOf(5, 10)).toBe('too few');
		expect(shortageOf(5, 6)).toBe('too few');
		// Enough, or an empty quantity field
		expect(shortageOf(5, 5)).toBeNull();
		expect(shortageOf(5, 1)).toBeNull();
		expect(shortageOf(5, null)).toBeNull();
		// Nothing to say when the warehouse didn't answer
		expect(shortageOf(null, 10)).toBeNull();
	});

	it('counts what is already in the cart, as the checkout does', () => {
		// 62 in stock, 50 already in the cart
		expect(shortageOf(62, 20, 50)).toBe('too few');
		expect(shortageOf(62, 12, 50)).toBeNull();
		// The cart alone is already more than the warehouse has, also while the quantity field is empty
		expect(shortageOf(62, null, 70)).toBe('too few');
	});

	it('reassures the customer that an out-of-stock product can still be ordered', () => {
		expect(noteFor(0, 1)).toContain(
			'Out of stock right now, but you can still order it. We’ll restock it for you, so it will take a little longer to arrive.'
		);
	});

	it('tells the customer that an order of more than the warehouse has takes a little longer', () => {
		expect(noteFor(5, 10)).toContain(
			'We have 5 in stock, so we’ll restock the rest for you. Your order will take a little longer to arrive.'
		);
		expect(noteFor(1200, 6000)).toContain('We have 1,200 in stock');
	});

	it('mentions what is already in the cart when that makes it too many', () => {
		expect(noteFor(62, 20, 50)).toContain(
			'We have 62 in stock and there are already 50 in your cart, so we’ll restock the rest for you. Your order will take a little longer to arrive.'
		);
		expect(noteFor(62, 12, 50)).toBe('');
	});

	it('points to the checkout for the delivery date', () => {
		for (const note of [noteFor(0, 1), noteFor(5, 10), noteFor(62, 20, 50)]) {
			expect(note).toMatch(/You’ll see the delivery date at checkout\.<\/p>$/);
		}
	});

	it('says nothing when the warehouse has enough, or its stock is unknown', () => {
		expect(noteFor(5, 5)).toBe('');
		expect(noteFor(40000, 1)).toBe('');
		expect(noteFor(null, 10)).toBe('');
	});

	it('shows the note on the product page, under the quantity', () => {
		const outOfStock = render(ProductPage, { props: { data: { product: bossMug, quantity: 0 } } }).body;
		expect(outOfStock).toContain('you can still order it');
		expect(outOfStock).toMatch(/aria-describedby="restock-note"/);
		expect(outOfStock).toContain('id="restock-note"');
		// Still possible to add to the cart
		expect(outOfStock).toContain('Add to cart');

		for (const quantity of [40000, null]) {
			const html = render(ProductPage, { props: { data: { product: bossMug, quantity } } }).body;
			expect(html).not.toContain('restock-note');
		}
	});

	it('counts the ones already in the cart on the product page', () => {
		addToCart({ product: bossMug, quantity: 62, text: '', textColour: 'Black' });
		// One more than the warehouse's 62
		const html = render(ProductPage, { props: { data: { product: bossMug, quantity: 62 } } }).body;
		expect(html).toContain('there are already 62 in your cart');
		expect(html).toMatch(/aria-describedby="restock-note"/);
		// Another product in the cart doesn't count
		emptyCart();
		addToCart({ product: mug, quantity: 500, text: 'Best mum', textColour: 'Pink' });
		expect(render(ProductPage, { props: { data: { product: bossMug, quantity: 62 } } }).body).not.toContain('restock-note');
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

// Stands in for the warehouse requests' time limit (AbortSignal.timeout), so a test can make it run out
// straight away instead of waiting for it; fake timers don't reach AbortSignal.timeout
function fakeStockTimeLimit() {
	const controller = new AbortController();
	const timeLimit = { ms: 0, runOut: () => controller.abort(new DOMException('The operation timed out', 'TimeoutError')) };
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
		timeLimit.ms = ms;
		return controller.signal;
	});
	return timeLimit;
}

// What the warehouse has: only the mug of all the webshop's products, and an item the webshop doesn't sell
const warehouseStock = [
	{ sku: '02-L-W-00', quantity: 40000, threshold: 10000 },
	{ sku: 'WH-ITEM-001', quantity: 25, threshold: 10 }
];

const loadShopWith = (fetch: typeof globalThis.fetch) => loadShop({ fetch } as unknown as Parameters<typeof loadShop>[0]);
// Runs the product page's load for /products/<sku>
const loadSku = (sku: string, fetch: typeof globalThis.fetch) =>
	loadProduct({ params: { sku }, fetch } as unknown as Parameters<typeof loadProduct>[0]);

describe('Loading from the backend', () => {
	// The loads log what went wrong; keep that out of the test output
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => vi.restoreAllMocks());

	describe('the shop', () => {
		it('gets the products from the webshop-service and their stock from the warehouse', async () => {
			const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': answerWith(warehouseStock) });
			const data = await loadShopWith(fetch);
			expect(fetch).toHaveBeenCalledWith(`${API_URL}/webshop/products`);
			expect(fetch).toHaveBeenCalledWith(`${API_URL}/warehouse/stock`, { signal: expect.any(AbortSignal) });
			expect(data.products).toEqual(products);
			expect(data.loadFailed).toBe(false);
			expect(data.quantities['02-L-W-00']).toBe(40000);
		});

		it('gives a product the warehouse does not list a quantity of 0', async () => {
			const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': answerWith(warehouseStock) });
			const { quantities } = await loadShopWith(fetch);
			expect(quantities['01-S-P-01']).toBe(0);
			expect(Object.keys(quantities)).toHaveLength(products.length);
		});

		it('shows the stock as unknown when the warehouse cannot be reached', async () => {
			for (const warehouse of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': warehouse });
				const data = await loadShopWith(fetch);
				expect(data.products).toEqual(products);
				expect(Object.values(data.quantities).every((quantity) => quantity === null)).toBe(true);
			}
		});

		it('shows the stock as unknown when the warehouse does not answer in time', async () => {
			const timeLimit = fakeStockTimeLimit();
			const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': noAnswer });
			const loading = loadShopWith(fetch);
			timeLimit.runOut();
			const data = await loading;
			expect(timeLimit.ms).toBe(STOCK_TIMEOUT_MS);
			expect(data.products).toEqual(products);
			expect(Object.values(data.quantities).every((quantity) => quantity === null)).toBe(true);
		});

		it('still opens when the products cannot be loaded', async () => {
			for (const webshop of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products': webshop, '/warehouse/stock': answerWith(warehouseStock) });
				expect(await loadShopWith(fetch)).toEqual({ products: [], quantities: {}, loadFailed: true });
			}
		});
	});

	describe('a product page', () => {
		it('gets the product from the webshop-service and its stock from the warehouse', async () => {
			const fetch = fakeGateway({
				'/webshop/products/02-L-W-00': answerWith(mug),
				'/warehouse/stock/02-L-W-00': answerWith(warehouseStock[0])
			});
			expect(await loadSku('02-L-W-00', fetch)).toEqual({ product: mug, quantity: 40000 });
		});

		it('gives a product the warehouse does not list a quantity of 0', async () => {
			const fetch = fakeGateway({ '/webshop/products/02-L-W-00': answerWith(mug) });
			expect(await loadSku('02-L-W-00', fetch)).toEqual({ product: mug, quantity: 0 });
		});

		it('shows the stock as unknown when the warehouse cannot be reached', async () => {
			for (const warehouse of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products/02-L-W-00': answerWith(mug), '/warehouse/stock/02-L-W-00': warehouse });
				expect(await loadSku('02-L-W-00', fetch)).toEqual({ product: mug, quantity: null });
			}
		});

		it('shows the stock as unknown when the warehouse does not answer in time', async () => {
			const timeLimit = fakeStockTimeLimit();
			const fetch = fakeGateway({ '/webshop/products/02-L-W-00': answerWith(mug), '/warehouse/stock/02-L-W-00': noAnswer });
			const loading = loadSku('02-L-W-00', fetch);
			timeLimit.runOut();
			expect(await loading).toEqual({ product: mug, quantity: null });
			expect(timeLimit.ms).toBe(STOCK_TIMEOUT_MS);
		});

		it('shows the error page when the product cannot be loaded', async () => {
			for (const webshop of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products/02-L-W-00': webshop, '/warehouse/stock/02-L-W-00': answerWith(warehouseStock[0]) });
				await expect(loadSku('02-L-W-00', fetch)).rejects.toMatchObject({ status: 503 });
			}
		});

		it('gives a 404 for a product that does not exist or a SKU that is not valid', async () => {
			// The webshop-service answers 404 for 99-X-X-99 (fakeGateway's default) and 400 for NOPE
			await expect(loadSku('99-X-X-99', fakeGateway({}))).rejects.toMatchObject({ status: 404 });
			await expect(loadSku('NOPE', fakeGateway({ '/webshop/products/NOPE': answerStatus(400) }))).rejects.toMatchObject({ status: 404 });
		});
	});
});

describe('Unknown orders', () => {
	it('gives a 404 for an order that does not exist', () => {
		expect(() => loadOrder({ params: { id: 'ORD-0000' } } as Parameters<typeof loadOrder>[0])).toThrow(
			expect.objectContaining({ status: 404 })
		);
	});
});

describe('Cart', () => {
	it('adds, totals and removes items', () => {
		addToCart({ product: mug, quantity: 2, text: 'Hi', textColour: 'Black' });
		addToCart({ product: bossMug, quantity: 1, text: '', textColour: 'Black' });
		expect(cart.length).toBe(2);
		expect(cartTotalCents()).toBe(2 * 1800 + 1600);

		removeFromCart(0);
		expect(cart.length).toBe(1);
		expect(cartTotalCents()).toBe(1600);
	});
});

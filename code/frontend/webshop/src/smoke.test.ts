// Smoke tests: every page renders without crashing and shows its main parts.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The pages use SvelteKit's `page` (current URL) and `goto` (navigation); in the tests we fake them
const page = vi.hoisted(() => ({ url: new URL('http://localhost/'), status: 404, error: { message: 'Not found' } }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

import { addToCart, cart, cartTotalCents, emptyCart, removeFromCart } from '#lib/cart.svelte.ts';
import { customizableProducts } from '#lib/customization.ts';
import { MAX_QUANTITY, orders, paymentMethods, products } from '#lib/sampleData.ts';
import Layout from './routes/+layout.svelte';
import ErrorPage from './routes/+error.svelte';
import Shop from './routes/+page.svelte';
import ProductPage from './routes/products/[sku]/+page.svelte';
import PersonalisePage from './routes/personalise/[product]/+page.svelte';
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

const mug = products.find((p) => p.sku === '02-L-W-00')!;
const bossMug = products.find((p) => p.sku === '02-L-W-01')!;
const mugs = customizableProducts(products).find((p) => p.id === 'mug')!;
const delayedOrder = orders.find((o) => o.id === 'ORD-1842')!;
const deliveredOrder = orders.find((o) => o.id === 'ORD-5530')!;

beforeEach(() => emptyCart());

describe('Webshop pages', () => {
	it('renders the shop with each customizable product once and every ready-made design', () => {
		const html = render(Shop).body;
		expect(html).toContain('Shop');
		for (const product of customizableProducts(products)) expect(html).toContain(`href="/personalise/${product.id}"`);
		for (const product of products.filter((p) => !p.customizable)) expect(html).toContain(`href="/products/${product.sku}"`);
		// The blanks are chosen on their product's page, not shown one by one
		expect(html).not.toContain('href="/products/02-L-W-00"');
	});

	it('renders the personalise page with size, colour, text and text colour', () => {
		const html = render(PersonalisePage, { props: { data: { product: mugs } } }).body;
		expect(html).toContain('<h1>Mug</h1>');
		for (const label of ['Size', 'Colour', 'Your text', 'Text colour', 'Quantity']) expect(html).toContain(`>${label}</label>`);
		expect(html).toContain('0 / 30 letters');
		expect(html).toContain('Add to cart');
	});

	it('renders a ready-made product page without the personalisation fields', () => {
		const html = render(ProductPage, { props: { data: { product: bossMug } } }).body;
		expect(html).toContain('"Best Boss" mug');
		expect(html).toContain('Add to cart');
		expect(html).not.toContain('Your text');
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
		expect(MAX_QUANTITY).toBeGreaterThanOrEqual(10000);
		expect(render(ProductPage, { props: { data: { product: bossMug } } }).body).toContain(`max="${MAX_QUANTITY}"`);
		expect(render(PersonalisePage, { props: { data: { product: mugs } } }).body).toContain(`max="${MAX_QUANTITY}"`);
	});

	it('asks for the address and payment method at checkout before the order can be placed', () => {
		expect(render(Checkout).body).toContain('Your cart is empty');

		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		const html = render(Checkout).body;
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

describe('Unknown products and orders', () => {
	it('gives a 404 for a product that does not exist', () => {
		expect(() => loadProduct({ params: { sku: 'NOPE' } } as Parameters<typeof loadProduct>[0])).toThrow(
			expect.objectContaining({ status: 404 })
		);
	});

	it('gives a 404 for an order that does not exist', () => {
		expect(() => loadOrder({ params: { id: 'ORD-0000' } } as Parameters<typeof loadOrder>[0])).toThrow(
			expect.objectContaining({ status: 404 })
		);
	});
});

describe('Cart', () => {
	it('adds, totals and removes items', () => {
		addToCart({ product: mug, quantity: 2, text: 'Hi', textColour: 'Black' });
		addToCart({ product: products.find((p) => p.sku === '02-L-W-01')!, quantity: 1, text: '', textColour: 'Black' });
		expect(cart.length).toBe(2);
		expect(cartTotalCents()).toBe(2 * 1800 + 1600);

		removeFromCart(0);
		expect(cart.length).toBe(1);
		expect(cartTotalCents()).toBe(1600);
	});
});

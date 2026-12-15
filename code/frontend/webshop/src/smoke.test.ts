// Smoke tests: every page renders without crashing and shows its main parts.
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The pages use SvelteKit's `page` (current URL) and `goto` (navigation); in the tests we fake them
const page = vi.hoisted(() => ({ url: new URL('http://localhost/'), status: 404, error: { message: 'Not found' } }));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

import {
	API_URL,
	STOCK_TIMEOUT_MS,
	changeOrderStatus,
	confirmReceipt,
	getOrder,
	isStaffToken,
	logIn,
	logInAsStaff,
	placeOrder,
	register,
	requestReturn,
	type Order
} from '#lib/api.ts';
import { addToCart, cart, cartAsOrderParts, cartTotalCents, emptyCart, removeFromCart } from '#lib/cart.svelte.ts';
import { customizableProducts } from '#lib/customization.ts';
import { MAX_QUANTITY, paymentMethods } from '#lib/sampleData.ts';
import { endSession, endStaffSession, nextPage, session, startSession, startStaffSession } from '#lib/session.svelte.ts';
import { changeMessage, statusChoices, whoMovesItOn } from '#lib/staffStatuses.ts';
import { delayText, formatDateTime, latestUpdateText, progressOf, serviceStatusText } from '#lib/orders.ts';
import { bySku, catalog } from './catalog.fixture.ts';
import Layout from './routes/+layout.svelte';
import ErrorPage from './routes/+error.svelte';
import Shop from './routes/+page.svelte';
import { load as loadShop } from './routes/+page.ts';
import ProductPage from './routes/products/[sku]/+page.svelte';
import PersonalisePage from './routes/personalise/[product]/+page.svelte';
import RestockNote from '#lib/components/RestockNote.svelte';
import { shortageOf } from '#lib/stock.ts';
import { load as loadProduct } from './routes/products/[sku]/+page.ts';
import Cart from './routes/cart/+page.svelte';
import Checkout from './routes/checkout/+page.svelte';
import Login from './routes/login/+page.svelte';
import Register from './routes/register/+page.svelte';
import MyOrders from './routes/orders/+page.svelte';
import { load as loadMyOrders } from './routes/orders/+page.ts';
import { load as loadOrder } from './routes/orders/[id]/+layout.ts';
import OrderPage from './routes/orders/[id]/+page.svelte';
import ReturnPage from './routes/orders/[id]/return/+page.svelte';
import ReturnConfirmation from './routes/orders/[id]/return/confirmation/+page.svelte';
import StaffPage from './routes/staff/+page.svelte';
import { load as loadStaff } from './routes/staff/+page.ts';
import { answerStatus, answerWith, fakeGateway, fakeStockTimeLimit, noAnswer, unreachable } from './gateway.fixture.ts';
import { customer, orderAt, statusLabelled, statuses, tracking } from './orders.fixture.ts';

// The webshop-service's products (see catalog.fixture.ts): a blank to personalise and two ready-made designs from it
const products = catalog;
const mug = bySku('02-L-W-00');
const bossMug = bySku('02-L-W-01');
const mugs = customizableProducts(products).find((p) => p.id === 'mug')!;

const staff = { email: 'staff@example.com', token: 'staff-token' };

beforeEach(() => {
	emptyCart();
	endSession();
	endStaffSession();
});

describe('Webshop pages', () => {
	it('renders the shop with each customizable product once, every ready-made design, and their stock', () => {
		const quantities = {
			...Object.fromEntries(products.map((p) => [p.sku, 50])),
			// No large white shirt left, no cushions at all, and none of the "Best Boss" mugs
			'03-L-W-00': 0,
			'06-M-W-00': 0,
			'06-M-B-00': 0,
			'02-L-W-01': 0,
			'01-S-P-01': 40000
		};
		const html = render(Shop, { props: { data: { products, quantities, loadFailed: false } } }).body;
		expect(html).toContain('Shop');
		for (const product of customizableProducts(products)) expect(html).toContain(`href="/personalise/${product.id}"`);
		for (const product of products.filter((p) => !p.customizable)) expect(html).toContain(`href="/products/${product.sku}"`);
		// The blanks are chosen on their product's page, not shown one by one
		expect(html).not.toContain('href="/products/02-L-W-00"');

		// A customizable product lists the stock of each size and colour; one in a single size and colour, and a
		// ready-made design, show their own
		const card = (id: string) => html.slice(html.indexOf(`href="/personalise/${id}"`), html.indexOf('</a>', html.indexOf(`href="/personalise/${id}"`)));
		const lines = (id: string) => [...card(id).matchAll(/<li><span>([^<]+)<\/span>(?:\s|<!--[^>]*-->)*<span class="pill [a-z]+">([^<]+)<\/span>/g)].map(([, variant, stock]) => `${variant}: ${stock}`);
		expect(lines('shirt')).toEqual(['Medium · White: 50 in stock', 'Medium · Black: 50 in stock', 'Medium · Pink: 50 in stock', 'Large · White: Out of stock']);
		expect(lines('mug')).toEqual(['Large · White: 50 in stock', 'Large · Black: 50 in stock']);
		expect(lines('cushion')).toEqual(['Medium · White: Out of stock', 'Medium · Blue: Out of stock']);
		expect(lines('teddy-bear')).toEqual([]);
		expect(card('teddy-bear')).toContain('50 in stock');
		expect(html).toContain('40,000 in stock'); // "Best Friends Forever" teddy bear
		expect(html).not.toContain('Some sizes or colours out of stock');
		expect(html).not.toMatch(/>In stock</);
		expect(html).not.toMatch(/>0 in stock</);
	});

	it('shows the stock as unknown on every card when the warehouse did not answer', () => {
		const quantities = Object.fromEntries(products.map((p) => [p.sku, null]));
		const html = render(Shop, { props: { data: { products, quantities, loadFailed: false } } }).body;
		// One for each size and colour of a customizable product, and one for each ready-made design
		expect(html.match(/Stock unknown/g)).toHaveLength(products.length);
	});

	it('tells the customer when the products could not be loaded', () => {
		const html = render(Shop, { props: { data: { products: [], quantities: {}, loadFailed: true } } }).body;
		expect(html).toContain('We couldn’t load the products');
	});

	it('renders the personalise page with size, colour, text and text colour', () => {
		const html = render(PersonalisePage, { props: { data: { product: mugs, quantities: { '02-L-W-00': 40000, '02-L-B-00': 241 } } } }).body;
		expect(html).toContain('<h1>Mug</h1>');
		for (const label of ['Size', 'Colour', 'Your text', 'Text colour', 'Quantity']) expect(html).toContain(`>${label}</label>`);
		expect(html).toContain('0 / 30 letters');
		// The stock is shown once a size and colour are chosen
		expect(html).toContain('Choose a size and colour to see how many we have in stock');
		expect(html).toContain('Add to cart');
	});

	it('renders a ready-made product page with its stock, without the personalisation fields', () => {
		const html = render(ProductPage, { props: { data: { product: bossMug, quantity: 120 } } }).body;
		expect(html).toContain('"Best Boss" mug');
		expect(html).toContain('120 in stock');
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
		expect(MAX_QUANTITY).toBe(100000);
		expect(render(ProductPage, { props: { data: { product: bossMug, quantity: 0 } } }).body).toContain(`max="${MAX_QUANTITY}"`);
		expect(render(PersonalisePage, { props: { data: { product: mugs, quantities: {} } } }).body).toContain(`max="${MAX_QUANTITY}"`);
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
		const order = { customerId: customer.id, paymentMethod: 'wero', deliveryAddress: 'Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands', parts };
		await expect(placeOrder(order, fetchFn)).resolves.toMatchObject({ id: 7 });
		expect(fetchFn).toHaveBeenCalledWith(`${API_URL}/webshop/orders/place`, expect.objectContaining({ method: 'POST', body: JSON.stringify(order) }));

		// A refused order shows the webshop-service's own message
		const refused = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Product not found' } }), { status: 404 }));
		await expect(placeOrder(order, refused)).rejects.toThrow('Product not found');
	});

	it('asks to log in at checkout, and keeps the cart while the customer does', () => {
		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		const html = render(Checkout, { props: { data: { stockOf: null } } }).body;
		expect(html).toContain('Log in or register to place your order');
		expect(html).toContain('href="/login?next=/checkout"');
		expect(html).toContain('href="/register?next=/checkout"');
		expect(html).not.toContain('Place order');
	});

	it('asks for the address and payment method at checkout before the order can be placed', () => {
		expect(render(Checkout, { props: { data: { stockOf: null } } }).body).toContain('Your cart is empty');

		startSession(customer);
		addToCart({ product: mug, quantity: 2, text: 'Best mum', textColour: 'Pink' });
		const html = render(Checkout, { props: { data: { stockOf: null } } }).body;
		expect(html).toContain('Ordering as Emma (emma@example.com)');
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
		// US-007: the customer has to choose; neither is chosen for them
		expect(html).toContain('<input type="radio" name="type" value="B2C" required');
		expect(html).not.toContain('checked');
	});

	it("renders My orders: the customer's orders, or a request to log in", () => {
		const html = render(MyOrders, { props: { data: { customer, orders: [orderAt('payment delayed', 12), orderAt('delivered', 9)] } } }).body;
		expect(html).toContain('href="/orders/12"');
		expect(html).toContain('href="/orders/9"');
		expect(html).toContain('Mug · Large · White × 2 and 1 more');
		expect(html).toContain('11 Dec 2026');
		expect(html).toContain('€56.95'); // €52.00 + €4.95 delivery
		expect(html).toContain('Payment delayed');

		expect(render(MyOrders, { props: { data: { customer, orders: [] } } }).body).toContain('You haven’t ordered anything yet');
		expect(render(MyOrders, { props: { data: { customer, orders: null } } }).body).toContain('Your orders could not be loaded');
		expect(render(MyOrders, { props: { data: { customer: null, orders: [] } } }).body).toContain('Log in to see your orders');
	});

	it('shows in My orders the latest update from the Control Tower with its time in CET, and the expected delivery (US-008, US-042)', () => {
		const onItsWay = { ...orderAt('processed', 12), tracking };
		const html = render(MyOrders, { props: { data: { customer, orders: [onItsWay, orderAt('received', 9)] } } }).body;
		expect(html).toContain('<th>Expected delivery</th>');
		expect(html).toContain('DHL: Road accident');
		expect(html).toContain('14 Dec 2026, 10:32 CET');
		expect(html).toContain('18 Dec 2026'); // its expected delivery
		expect(html).toContain('Delayed 6 days');
		// Received: no expected delivery any more, and no tracking without the Control Tower
		expect(html.match(/<span class="muted">–<\/span>/g)).toHaveLength(1);
	});

	it("shows on an order's page the latest update and every delay, Hong Kong's as a delay of the order (US-042)", () => {
		const html = render(OrderPage, { props: { data: { order: { ...orderAt('in transit'), tracking } } } }).body;
		expect(html).toContain('Latest update: DHL: Road accident · 14 Dec 2026, 10:32 CET');
		expect(html).toContain('Your gift is taking a little longer');
		expect(html).toContain('GIFTS-4-U reported a delay of 2 days (payment delayed)<');
		expect(html).toContain('DHL reported a delay of 1 day (stuck in customs)<');
		expect(html).toContain('Our supplier in Hong Kong reported a delay of 3 days<');
		expect(html).toContain('The expected delivery above already includes this. We’ve emailed you the new date too.');

		// While the payment is late, that is told once, by the status
		const late = render(OrderPage, { props: { data: { order: { ...orderAt('payment delayed'), tracking } } } }).body;
		expect(late).toContain('This adds 2 days to the delivery');
		expect(late).not.toContain('GIFTS-4-U reported a delay');
		// Delivered: the delays don't matter any more; without the Control Tower there's no latest update
		const delivered = render(OrderPage, { props: { data: { order: { ...orderAt('delivered'), tracking: null } } } }).body;
		expect(delivered).not.toContain('taking a little longer');
		expect(delivered).not.toContain('Latest update');
	});

	it("writes the Control Tower's updates the way customers read them", () => {
		expect(serviceStatusText('IN_TRANSIT')).toBe('In transit');
		expect(serviceStatusText('Ready for Pickup')).toBe('Ready for pickup');
		expect(latestUpdateText({ organization: 'Webshop', status: 'processed' })).toBe('GIFTS-4-U: Processed');
		expect(latestUpdateText({ organization: 'Warehouse', status: 'Picking' })).toBe('Our warehouse: Picking');
		expect(delayText({ organization: 'PRINTZ', days: 2, reason: null })).toBe('PRINTZ reported a delay of 2 days');
		// In CEST in summer
		expect(formatDateTime('2026-07-14T09:32:00.000Z')).toBe('14 Jul 2026, 11:32 CEST');
	});

	it('renders an order with its progress, products and summary', () => {
		const html = render(OrderPage, { props: { data: { order: orderAt('processed') } } }).body;
		expect(html).toContain('My order · #12');
		expect(html).toContain('Processed');
		expect(html).toContain('Order is being prepared and is not on its way to the customer yet');
		expect(html).toContain('“Best mum” in pink');
		expect(html).toContain('"Best Boss" mug');
		expect(html).toContain('€56.95');
		expect(html).toContain('Paid by Bank transfer');
		// Ordered is done, and the order is now in production: Shipped isn't reached, nor is the line to it coloured
		expect(html.match(/class="step done"/g)).toHaveLength(1);
		expect(html.match(/class="step done current" aria-current="step"/g)).toHaveLength(1);
		// Not shipped yet: nothing to confirm or return
		expect(html).not.toContain('Confirm receipt');
		expect(html).not.toContain('href="/orders/12/return"');
	});

	it('never shows the progress ahead of the order: the line stops at the step it is at', () => {
		// D: done, with the line to the next step coloured; C: where the order is now, without it; -: not reached
		const bar = (label: string) => progressOf(orderAt(label)).map(({ done, current }) => (current ? 'C' : done ? 'D' : '-')).join('');
		expect(bar('placed')).toBe('C---');
		expect(bar('payment delayed')).toBe('C---');
		expect(bar('processed')).toBe('DC--');
		expect(bar('in transit')).toBe('DDC-');
		expect(bar('delivered')).toBe('DDDD');
		expect(bar('return requested')).toBe('DDDD');
	});

	it('tells the customer when their payment is late, which delays the order', () => {
		const html = render(OrderPage, { props: { data: { order: orderAt('payment delayed') } } }).body;
		expect(html).toContain('Your gift is taking a little longer');
		expect(html).toContain('This adds 2 days to the delivery');
		expect(render(OrderPage, { props: { data: { order: orderAt('placed') } } }).body).not.toContain('taking a little longer');
	});

	it('lets the customer confirm receipt once the order is shipped, and return it once delivered', () => {
		const shipped = render(OrderPage, { props: { data: { order: orderAt('in transit') } } }).body;
		expect(shipped).toContain('Confirm receipt');
		expect(shipped).not.toContain('href="/orders/12/return"');

		const delivered = render(OrderPage, { props: { data: { order: orderAt('delivered') } } }).body;
		expect(delivered).toContain('Confirm receipt');
		expect(delivered).toContain('href="/orders/12/return"');

		const received = render(OrderPage, { props: { data: { order: orderAt('received') } } }).body;
		expect(received).not.toContain('Confirm receipt');
		expect(received).toContain('You confirmed that your gifts arrived on 12 Dec 2026');
		expect(received).toContain('href="/orders/12/return"');

		expect(render(OrderPage, { props: { data: { order: orderAt('return requested') } } }).body).toContain('You requested a return');
	});

	it('renders the return form with each product, and its confirmation', () => {
		const form = render(ReturnPage, { props: { data: { order: orderAt('delivered') } } }).body;
		expect(form).toContain('Reason for return');
		expect(form).toContain('Wrong product / wrong photo');
		expect(form).toContain('ordered 2');
		expect(form).toMatch(/max="2"[^>]*value="2"|value="2"[^>]*max="2"/);
		expect(form).toContain('Submit return');

		expect(render(ReturnPage, { props: { data: { order: orderAt('in transit') } } }).body).toContain('can’t be returned right now');

		page.url = new URL('http://localhost/orders/12/return/confirmation?reason=Damaged');
		const confirmation = render(ReturnConfirmation, { props: { data: { order: orderAt('return requested') } } }).body;
		expect(confirmation).toContain('Return confirmation');
		expect(confirmation).toContain('#12 · Damaged');
		expect(confirmation).toContain('Return requested');
	});

	it('renders the staff page with the statuses each order can move to', () => {
		const orders = [orderAt('placed', 14), orderAt('processed', 13), orderAt('received', 12)];
		const html = render(StaffPage, { props: { data: { orders, statuses } } }).body;
		expect(html).toContain('href="/orders/14"');
		expect(html).toContain('Emma');
		expect(html).toContain('Payment delayed (+2 days)');
		expect(html).not.toContain('In transit</option>');
		expect(html).toContain('Comes from DHL');
		expect(html).toContain('Set by the customer');
		expect(render(StaffPage, { props: { data: { orders: null, statuses: [] } } }).body).toContain('The orders could not be loaded');

		startStaffSession(staff);
		const loggedIn = render(StaffPage, { props: { data: { orders, statuses } } }).body;
		expect(loggedIn).toContain('Logged in as staff@example.com');
		expect(loggedIn).toContain('Log out as staff');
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
		expect(html).toContain('href="/login"');
		expect(html).not.toContain('href="/staff"');

		startSession(customer);
		const loggedIn = render(Layout, { props: { children } }).body;
		expect(loggedIn).toContain('Hi, Emma');
		expect(loggedIn).toContain('Log out');
		expect(loggedIn).not.toContain('href="/login"');
		// A customer doesn't get the staff page in the menu, the staff do
		expect(loggedIn).not.toContain('href="/staff"');
		startStaffSession(staff);
		expect(render(Layout, { props: { children } }).body).toContain('href="/staff"');
		// Logged in as staff only: the menu doesn't ask to log in again
		endSession();
		const staffOnly = render(Layout, { props: { children } }).body;
		expect(staffOnly).toContain('href="/staff"');
		expect(staffOnly).not.toContain('href="/login"');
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

// What the warehouse has: the white mug and the "Best Boss" mug of all the webshop's products, and an item
// the webshop doesn't sell
const warehouseStock = [
	{ sku: '02-L-W-00', quantity: 40000, threshold: 10000 },
	{ sku: '02-L-W-01', quantity: 120, threshold: 20 },
	{ sku: 'WH-ITEM-001', quantity: 25, threshold: 10 }
];
const bossMugStock = warehouseStock[1];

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
		it("sends a blank to its customizable product's page", async () => {
			const fetch = fakeGateway({ '/webshop/products/02-L-W-00': answerWith(mug), '/warehouse/stock/02-L-W-00': answerWith(warehouseStock[0]) });
			await expect(loadSku('02-L-W-00', fetch)).rejects.toMatchObject({ status: 308, location: '/personalise/mug' });
		});

		it('gets the product from the webshop-service and its stock from the warehouse', async () => {
			const fetch = fakeGateway({
				'/webshop/products/02-L-W-01': answerWith(bossMug),
				'/warehouse/stock/02-L-W-01': answerWith(bossMugStock)
			});
			expect(await loadSku('02-L-W-01', fetch)).toEqual({ product: bossMug, quantity: 120 });
		});

		it('gives a product the warehouse does not list a quantity of 0', async () => {
			const fetch = fakeGateway({ '/webshop/products/02-L-W-01': answerWith(bossMug) });
			expect(await loadSku('02-L-W-01', fetch)).toEqual({ product: bossMug, quantity: 0 });
		});

		it('shows the stock as unknown when the warehouse cannot be reached', async () => {
			for (const warehouse of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products/02-L-W-01': answerWith(bossMug), '/warehouse/stock/02-L-W-01': warehouse });
				expect(await loadSku('02-L-W-01', fetch)).toEqual({ product: bossMug, quantity: null });
			}
		});

		it('shows the stock as unknown when the warehouse does not answer in time', async () => {
			const timeLimit = fakeStockTimeLimit();
			const fetch = fakeGateway({ '/webshop/products/02-L-W-01': answerWith(bossMug), '/warehouse/stock/02-L-W-01': noAnswer });
			const loading = loadSku('02-L-W-01', fetch);
			timeLimit.runOut();
			expect(await loading).toEqual({ product: bossMug, quantity: null });
			expect(timeLimit.ms).toBe(STOCK_TIMEOUT_MS);
		});

		it('shows the error page when the product cannot be loaded', async () => {
			for (const webshop of [answerStatus(502), unreachable]) {
				const fetch = fakeGateway({ '/webshop/products/02-L-W-01': webshop, '/warehouse/stock/02-L-W-01': answerWith(bossMugStock) });
				await expect(loadSku('02-L-W-01', fetch)).rejects.toMatchObject({ status: 503 });
			}
		});

		it('gives a 404 for a product that does not exist or a SKU that is not valid', async () => {
			// The webshop-service answers 404 for 99-X-X-99 (fakeGateway's default) and 400 for NOPE
			await expect(loadSku('99-X-X-99', fakeGateway({}))).rejects.toMatchObject({ status: 404 });
			await expect(loadSku('NOPE', fakeGateway({ '/webshop/products/NOPE': answerStatus(400) }))).rejects.toMatchObject({ status: 404 });
		});
	});
});

const loadOrderWith = (id: string, fetch: typeof globalThis.fetch) =>
	loadOrder({ params: { id }, fetch } as unknown as Parameters<typeof loadOrder>[0]);
const loadMyOrdersWith = (fetch: typeof globalThis.fetch) => loadMyOrders({ fetch } as unknown as Parameters<typeof loadMyOrders>[0]);
const loadStaffWith = (fetch: typeof globalThis.fetch) => loadStaff({ fetch } as unknown as Parameters<typeof loadStaff>[0]);
// GET /auth/me as the auth-service answers it for an account with this role
const authUser = (role: string) => () => Response.json({ user: { id: 1, email: 'someone@example.com', role } });
// What a fake gateway was sent: the body of its only call
const sentBody = (fetch: ReturnType<typeof fakeGateway>) => JSON.parse(String(fetch.mock.calls[0][1]?.body));

describe('Orders from the backend', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => vi.restoreAllMocks());

	it("gets the logged-in customer's orders for My orders, and none without a customer", async () => {
		expect(await loadMyOrdersWith(fakeGateway({}))).toEqual({ customer: null, orders: [] });

		startSession(customer);
		const fetch = fakeGateway({ '/webshop/customers/6/orders': answerWith([orderAt('placed')]) });
		const data = await loadMyOrdersWith(fetch);
		expect(data.orders).toEqual([orderAt('placed')]);
		expect(await loadMyOrdersWith(fakeGateway({ '/webshop/customers/6/orders': unreachable }))).toMatchObject({ orders: null });
	});

	it('gets one order, and gives a 404 for an order that does not exist', async () => {
		const order = orderAt('delivered');
		expect(await loadOrderWith('12', fakeGateway({ '/webshop/orders/12': answerWith(order) }))).toEqual({ order });
		await expect(loadOrderWith('99', fakeGateway({}))).rejects.toMatchObject({ status: 404 });
		await expect(loadOrderWith('abc', fakeGateway({ '/webshop/orders/abc': answerStatus(400) }))).rejects.toMatchObject({ status: 404 });
		await expect(loadOrderWith('12', fakeGateway({ '/webshop/orders/12': unreachable }))).rejects.toMatchObject({ status: 503 });
		expect(await getOrder('99', fakeGateway({}))).toBeNull();
	});

	it('gets every order, newest first, and every status for the staff page', async () => {
		startStaffSession(staff);
		const fetch = fakeGateway({ '/auth/me': authUser('STAFF'), '/webshop/orders': answerWith([orderAt('placed', 1), orderAt('placed', 2)]), '/webshop/order-statuses': answerWith(statuses) });
		const data = await loadStaffWith(fetch);
		expect(data.orders?.map((order) => order.id)).toEqual([2, 1]);
		expect(data.statuses).toEqual(statuses);
		expect(await loadStaffWith(fakeGateway({ '/auth/me': authUser('STAFF'), '/webshop/orders': unreachable }))).toEqual({ orders: null, statuses: [] });
		// An auth-service that can't be reached doesn't log the staff out
		expect(await loadStaffWith(fakeGateway({ '/auth/me': answerStatus(502) }))).toEqual({ orders: null, statuses: [] });
		expect(session.staff).toEqual(staff);
	});

	it('sends everyone who is not staff from the staff page to the login page, without loading any order', async () => {
		const toLogin = { status: 307, location: '/login?as=staff' };
		const everything = { '/webshop/orders': answerWith([orderAt('placed')]), '/webshop/order-statuses': answerWith(statuses) };

		// Nobody logged in, and a logged-in customer
		const nobody = fakeGateway(everything);
		await expect(loadStaffWith(nobody)).rejects.toMatchObject(toLogin);
		startSession(customer);
		await expect(loadStaffWith(nobody)).rejects.toMatchObject(toLogin);
		expect(nobody).not.toHaveBeenCalled();
		expect(session.customer).toEqual(customer);

		// An expired or made-up token, a deleted account, and an account that isn't staff
		for (const me of [answerStatus(401), answerStatus(404), authUser('USER')]) {
			startStaffSession(staff);
			const fetch = fakeGateway({ ...everything, '/auth/me': me });
			await expect(loadStaffWith(fetch)).rejects.toMatchObject(toLogin);
			expect(fetch).toHaveBeenCalledTimes(1);
			expect(session.staff).toBeNull();
		}
	});

	it('logs the staff in at the auth-service, and refuses an account that is not staff', async () => {
		const fetch = fakeGateway({ '/auth/login': () => Response.json({ token: 'staff-token', user: { id: 2, email: staff.email, role: 'STAFF' } }) });
		expect(await logInAsStaff(staff.email, 'supersecret1', fetch)).toEqual(staff);
		expect(sentBody(fetch)).toEqual({ email: staff.email, password: 'supersecret1' });

		const student = fakeGateway({ '/auth/login': () => Response.json({ token: 'user-token', user: { id: 1, email: 'student@example.com', role: 'USER' } }) });
		await expect(logInAsStaff('student@example.com', 'supersecret1', student)).rejects.toThrow('This account is not a staff account');
		// The auth-service's errors are a plain text
		const refused = fakeGateway({ '/auth/login': () => Response.json({ error: 'Invalid credentials' }, { status: 401 }) });
		await expect(logInAsStaff(staff.email, 'wrong', refused)).rejects.toThrow('Invalid credentials');

		const me = fakeGateway({ '/auth/me': authUser('ADMIN') });
		expect(await isStaffToken('admin-token', me)).toBe(true);
		expect(me.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer admin-token' });
	});

	it('only offers the staff the moves the webshop-service accepts', () => {
		const choices = (label: string) => statusChoices(orderAt(label), statuses).flatMap((choice) => choice.statuses.map((s) => s.label));
		expect(choices('placed')).toEqual(['payment delayed', 'processed']);
		// Only forward: a delayed payment can't go back to placed, so its 2 days are added once
		expect(choices('payment delayed')).toEqual(['processed']);
		expect(choices('processed')).toEqual([]);
		expect(choices('in transit')).toEqual([]);
		expect(choices('delivered')).toEqual([]);
		expect(choices('received')).toEqual([]);
		expect(choices('return requested')).toEqual([]);
	});

	it('only offers processed for an order with products, as the warehouse and PRINTZ need one', () => {
		const empty = (label: string) => ({ ...orderAt(label), orderParts: [] });
		const choices = (order: Order) => statusChoices(order, statuses).flatMap((choice) => choice.statuses.map((s) => s.label));
		expect(choices(empty('placed'))).toEqual(['payment delayed']);
		expect(choices(empty('payment delayed'))).toEqual([]);
		expect(whoMovesItOn(empty('payment delayed'))).toBe('Needs a product first');
	});

	it('says who moves an order on when the staff can not: DHL, then the customer', () => {
		expect(whoMovesItOn(orderAt('processed'))).toBe('Comes from DHL');
		expect(whoMovesItOn(orderAt('in transit'))).toBe('Comes from DHL');
		expect(whoMovesItOn(orderAt('delivered'))).toBe('Set by the customer');
		expect(whoMovesItOn(orderAt('return requested'))).toBe('Set by the customer');
	});

	it('tells the staff where a processed order went, and when a delay moved its delivery', () => {
		const placed = orderAt('placed');
		expect(changeMessage(placed, orderAt('processed'))).toBe('Order #12 is now “Processed”. It was handed over to the warehouse and PRINTZ.');
		const delayed = { ...orderAt('payment delayed'), estimatedDelivery: '2026-12-20T11:00:00.000Z' };
		expect(changeMessage(placed, delayed)).toBe('Order #12 is now “Payment delayed”. Its expected delivery moved to Sunday, 20 December 2026.');
		expect(changeMessage(orderAt('processed'), orderAt('in transit'))).toBe('Order #12 is now “In transit”.');
	});

	it('logs in, and shows the message when the email or password is wrong', async () => {
		const fetch = fakeGateway({ '/webshop/customers/login': answerWith(customer) });
		expect(await logIn('emma@example.com', 'supersecret1', fetch)).toEqual(customer);
		expect(fetch).toHaveBeenCalledWith(`${API_URL}/webshop/customers/login`, expect.objectContaining({ method: 'POST' }));
		expect(sentBody(fetch)).toEqual({ email: 'emma@example.com', password: 'supersecret1' });

		const refused = fakeGateway({ '/webshop/customers/login': () => Response.json({ error: { message: 'Invalid email or password' } }, { status: 401 }) });
		await expect(logIn('emma@example.com', 'wrong', refused)).rejects.toThrow('Invalid email or password');
	});

	it('registers a customer, and shows the message when the email is taken', async () => {
		const input = { username: 'Emma', email: 'emma@example.com', phone: '+31612345678', password: 'supersecret1', type: 'B2C' as const };
		const fetch = fakeGateway({ '/webshop/customers': answerWith(customer) });
		expect(await register(input, fetch)).toEqual(customer);
		expect(sentBody(fetch)).toEqual(input);

		const refused = fakeGateway({ '/webshop/customers': () => Response.json({ error: { message: 'Email already in use' } }, { status: 409 }) });
		await expect(register(input, refused)).rejects.toThrow('Email already in use');
	});

	it('changes a status, confirms receipt and requests a return', async () => {
		const status = fakeGateway({ '/webshop/orders/12/status': answerWith(orderAt('processed')) });
		expect((await changeOrderStatus(12, statusLabelled('processed').id, staff.token, status)).status.label).toBe('processed');
		expect(sentBody(status)).toEqual({ statusId: 3 });
		expect(status.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer staff-token' });

		const refused = fakeGateway({ '/webshop/orders/12/status': () => Response.json({ error: { message: 'Not allowed' } }, { status: 409 }) });
		await expect(changeOrderStatus(12, 7, staff.token, refused)).rejects.toThrow('Not allowed');

		const receipt = fakeGateway({ '/webshop/orders/12/confirm-receipt': answerWith(orderAt('received')) });
		expect((await confirmReceipt(12, receipt)).status.label).toBe('received');
		// What a customer does goes without the staff's token
		expect(receipt.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');

		const request = { reason: 'Damaged: the handle broke off', parts: [{ orderPartId: 30, quantity: 1 }] };
		const returned = fakeGateway({ '/webshop/orders/12/return': answerWith(orderAt('return requested')) });
		expect((await requestReturn(12, request, returned)).status.label).toBe('return requested');
		expect(sentBody(returned)).toEqual(request);
	});

	it('remembers the logged-in customer, and only sends them on to pages of the webshop', () => {
		startSession(customer);
		expect(session.customer).toEqual(customer);
		endSession();
		expect(session.customer).toBeNull();

		const next = (search: string) => nextPage(new URL(`http://localhost/login${search}`));
		expect(next('?next=/checkout')).toBe('/checkout');
		expect(next('')).toBe('/orders');
		expect(next('?next=//evil.example')).toBe('/orders');
		expect(next('?next=https://evil.example')).toBe('/orders');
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

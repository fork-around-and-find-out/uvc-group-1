// What a customer and the webshop's staff do in the webshop (http://localhost:5274)
import type { Page } from '@playwright/test';
import { SHORT, expect, reloadUntil } from './fixtures.ts';
import { PORTALS } from './urls.ts';

const PASSWORD = 'supersecret1';

export interface Customer {
	name: string;
	email: string;
}

// Every test registers a new customer, so it only ever sees its own orders, also when the tests run again on the same
// deployment
let customers = 0;
function newCustomer(): Customer {
	const id = `${Date.now()}-${++customers}`;
	return { name: `Test customer ${id}`, email: `system-test-${id}@example.com` };
}

// Registers as a consumer (B2C) or a business (B2B); the webshop logs the new customer in straight away
export async function register(page: Page, as: 'Consumer' | 'Business' = 'Consumer'): Promise<Customer> {
	const customer = newCustomer();
	await page.goto(`${PORTALS.webshop}/register`);
	await page.getByLabel(as).check();
	await page.getByLabel('Name', { exact: true }).fill(customer.name);
	await page.getByLabel('Email').fill(customer.email);
	await page.getByLabel('Phone').fill('+31 6 1234 5678');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Register' }).click();
	await expect(page.getByRole('heading', { name: 'My orders' })).toBeVisible();
	await expect(page.getByText(`Hi, ${customer.name}`)).toBeVisible();
	return customer;
}

export interface Personalisation {
	// The product in the URL of its page, e.g. 'mug' for /personalise/mug
	product: string;
	size: string;
	colour: string;
	text: string;
	textColour: string;
	quantity: number;
}

// Personalises a product on its page and puts it in the cart
export async function addPersonalisedProduct(page: Page, choice: Personalisation) {
	await page.goto(`${PORTALS.webshop}/personalise/${choice.product}`);
	await page.getByLabel('Size').selectOption(choice.size);
	await page.getByLabel('Colour', { exact: true }).selectOption(choice.colour);
	await page.getByLabel('Your text').fill(choice.text);
	await page.getByLabel('Text colour').selectOption(choice.textColour);
	await page.getByLabel('Quantity').fill(String(choice.quantity));
	await page.getByRole('button', { name: 'Add to cart' }).click();
	await expect(page.getByRole('heading', { name: 'Cart' })).toBeVisible();
}

export type PaymentMethod = 'Credit card' | 'Wero' | 'Bank transfer';

export interface PlacedOrder {
	id: number;
}

// Goes from the cart to the checkout, fills in the delivery address and pays. The confirmation gives the order number.
export async function checkOut(page: Page, customer: Customer, paymentMethod: PaymentMethod): Promise<PlacedOrder> {
	await goToCheckout(page);
	return placeOrder(page, customer, paymentMethod);
}

export async function goToCheckout(page: Page) {
	await page.getByRole('link', { name: 'Go to checkout' }).click();
	await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
}

// On the checkout: fills in the delivery address and pays
export async function placeOrder(page: Page, customer: Customer, paymentMethod: PaymentMethod): Promise<PlacedOrder> {
	await page.getByLabel('Full name').fill(customer.name);
	await page.getByLabel('Street and house number').fill('Dorpsstraat 1');
	await page.getByLabel('Postcode').fill('1234 AB');
	await page.getByLabel('City').fill('Amsterdam');
	await page.getByLabel(paymentMethod).check();
	await page.getByRole('button', { name: 'Place order' }).click();
	await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
	const id = Number(await page.getByText('Your order number is').locator('strong').textContent());
	expect(id).toBeGreaterThan(0);
	return { id };
}

// The row of an order on My orders
export const myOrderRow = (page: Page, orderId: number) =>
	page.getByRole('row').filter({ has: page.getByRole('link', { name: `#${orderId}`, exact: true }) });

// Opens My orders until the order has this status. The webshop asks DHL and the Control Tower each time the page opens.
export async function expectMyOrderStatus(page: Page, orderId: number, status: string) {
	await page.goto(`${PORTALS.webshop}/orders`);
	// The Status cell also holds the latest update, e.g. "DHL: In transit", so the status is the text that is only that
	const statusCell = myOrderRow(page, orderId).getByRole('cell').nth(4);
	await reloadUntil(page, () => expect(statusCell.getByText(status, { exact: true })).toBeVisible(SHORT));
}

export async function openMyOrder(page: Page, orderId: number) {
	await page.goto(`${PORTALS.webshop}/orders/${orderId}`);
	await expect(page.getByRole('heading', { name: `My order · #${orderId}` })).toBeVisible();
}

// The expected delivery on the order's page, e.g. 'Thursday, 7 January 2027'
export async function expectedDeliveryOf(page: Page, orderId: number) {
	await openMyOrder(page, orderId);
	const shown = await page.getByText(/^Expected delivery: /).textContent();
	return (shown ?? '').replace('Expected delivery: ', '').trim();
}

// The date some days after a date the webshop shows, as it shows the day: 'Thursday, 7 January 2027' + 5 → '12 January 2027'
export function daysAfter(shown: string, days: number) {
	const date = new Date(`${shown.replace(/^[A-Za-z]+,?\s+/, '')} 12:00 UTC`);
	date.setUTCDate(date.getUTCDate() + days);
	return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export async function confirmReceipt(page: Page, orderId: number) {
	await openMyOrder(page, orderId);
	await page.getByRole('button', { name: 'Confirm receipt' }).click();
	await expect(page.getByText('You confirmed that your gifts arrived')).toBeVisible();
}

// Returns the whole order, for one of the reasons the form offers
export async function requestReturn(page: Page, orderId: number, reason: string, description: string) {
	await openMyOrder(page, orderId);
	await page.getByRole('link', { name: 'Return an item' }).click();
	await expect(page.getByRole('heading', { name: 'Return an item' })).toBeVisible();
	await page.getByLabel(reason, { exact: true }).check();
	await page.getByLabel('Describe the problem').fill(description);
	await page.getByRole('button', { name: 'Submit return' }).click();
	await expect(page.getByRole('heading', { name: 'Return confirmation' })).toBeVisible();
}

// The webshop's staff log in with their auth-service account (the seeded staff@example.com)
export async function logInAsStaff(page: Page, email = 'staff@example.com') {
	await page.goto(`${PORTALS.webshop}/login?as=staff`);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in' }).click();
}

// On the staff page: chooses the order's new status and saves it; resolves with what the page says about it
export async function changeStatusAsStaff(page: Page, orderId: number, status: string | RegExp) {
	await page.goto(`${PORTALS.webshop}/staff`);
	const select = page.getByLabel(`New status of order #${orderId}`, { exact: true });
	const option = select.getByRole('option', { name: status });
	await select.selectOption({ label: (await option.textContent())?.trim() ?? '' });
	await page.getByRole('row').filter({ has: select }).getByRole('button', { name: 'Change' }).click();
	const message = page.getByRole('status').filter({ hasText: `Order #${orderId} is now` });
	await expect(message).toBeVisible();
	return message;
}

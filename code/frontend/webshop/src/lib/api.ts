// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends each prefix on to its service: GET /webshop/products → webshop-service GET /products,
// GET /warehouse/stock → warehouse-service GET /stock.
import type { Product } from './sampleData.ts';

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
}

// A service refused a request: its own message (e.g. "Invalid email or password"), which the pages show as it is,
// and the HTTP status
export class RefusedError extends Error {
	status: number;
	constructor(message: string, status: number) {
		super(message);
		this.name = 'RefusedError';
		this.status = status;
	}
}

// Throws a RefusedError unless the service did what it was asked. Every service answers { meta, error: { message } }
// when it refuses; the auth-service and the gateway { error: message }.
async function checkRefused(response: Response): Promise<void> {
	if (response.ok) return;
	const body: { error?: { message?: string } | string } | null = await response.json().catch(() => null);
	const message = typeof body?.error === 'string' ? body.error : body?.error?.message;
	throw new RefusedError(message ?? `The API gateway answered ${response.status}`, response.status);
}

// Like readData, but a refusal throws the service's own message
async function readDataOrMessage<T>(response: Response): Promise<T> {
	await checkRefused(response);
	return readData(response);
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

// Sends a JSON body to the webshop-service, with the staff's token for what only they can do
const sendToWebshop = (fetchFn: typeof fetch, path: string, body?: unknown, staffToken?: string) =>
	fetchFn(`${API_URL}/webshop${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...(staffToken ? bearer(staffToken) : {}) },
		body: JSON.stringify(body ?? {})
	});

// The products table of the webshop-service.
// Each product also carries its stock level and delivery time; the webshop doesn't use those: it reads the stock
// from the warehouse, and the checkout estimates the delivery time itself (src/lib/delivery.ts).
export async function getProducts(fetchFn: typeof fetch = fetch): Promise<Product[]> {
	return readData(await fetchFn(`${API_URL}/webshop/products`));
}

// One product, or null when the webshop-service has no product with this SKU
export async function getProduct(sku: string, fetchFn: typeof fetch = fetch): Promise<Product | null> {
	const response = await fetchFn(`${API_URL}/webshop/products/${encodeURIComponent(sku)}`);
	// 404: no such product; 400: not even a valid SKU (e.g. /products/abc)
	if (response.status === 404 || response.status === 400) return null;
	return readData(response);
}

// A warehouse that hasn't answered after this long counts as not answering, so the pages don't wait for it.
// The webshop-service gives the warehouse the same time.
export const STOCK_TIMEOUT_MS = 2000;

// Asks the warehouse-service (through the gateway) and gives up after STOCK_TIMEOUT_MS
const askWarehouse = (fetchFn: typeof fetch, path: string) =>
	fetchFn(`${API_URL}/warehouse${path}`, { signal: AbortSignal.timeout(STOCK_TIMEOUT_MS) });

// A row of the warehouse-service's stock table
interface StockLevel {
	sku: string;
	quantity: number;
	threshold: number | null;
}

// How many of each SKU the warehouse has, in one request. A SKU the warehouse doesn't list has 0.
export async function getStockQuantities(fetchFn: typeof fetch = fetch): Promise<(sku: string) => number> {
	const levels: StockLevel[] = await readData(await askWarehouse(fetchFn, '/stock'));
	const quantities = new Map(levels.map((level) => [level.sku, level.quantity]));
	return (sku) => quantities.get(sku) ?? 0;
}

// How many of one SKU the warehouse has; 0 when the warehouse doesn't list it
export async function getStockQuantity(sku: string, fetchFn: typeof fetch = fetch): Promise<number> {
	const response = await askWarehouse(fetchFn, `/stock/${encodeURIComponent(sku)}`);
	if (response.status === 404) return 0;
	const level: StockLevel = await readData(response);
	return level.quantity;
}

// When the warehouse doesn't answer (it can't be reached, gives an error or takes too long) the stock is
// unknown (null), not 0: the pages still open without it
export async function stockOrUnknown<T>(request: Promise<T>): Promise<T | null> {
	try {
		return await request;
	} catch (err) {
		console.error('The warehouse did not answer, the stock is shown as unknown:', err);
		return null;
	}
}

// A customer as the webshop-service gives it: never with the password
// A consumer (B2C) or a business (B2B), whose orders come first
export type CustomerType = 'B2B' | 'B2C';

export interface Customer {
	id: number;
	username: string;
	email: string;
	phone: string;
	type: CustomerType;
}

// Throws "Invalid email or password" when the webshop-service doesn't know the combination
export async function logIn(email: string, password: string, fetchFn: typeof fetch = fetch): Promise<Customer> {
	return readDataOrMessage(await sendToWebshop(fetchFn, '/customers/login', { email, password }));
}

// Throws the webshop-service's message when it refuses, e.g. an email that is already registered
export async function register(
	customer: { username: string; email: string; phone: string; password: string; type: 'B2B' | 'B2C' },
	fetchFn: typeof fetch = fetch
): Promise<Customer> {
	return readDataOrMessage(await sendToWebshop(fetchFn, '/customers', customer));
}

// The webshop's staff log in at the auth-service, which has its own accounts, apart from the webshop's customers.
// The token proves it to the webshop-service.
export interface StaffLogin {
	email: string;
	token: string;
}

// The same roles as the webshop-service's requireStaff. Registering at the auth-service always gives USER.
const isStaff = (user: { role: string }) => ['STAFF', 'ADMIN'].includes(user.role);

// Throws "Invalid credentials" when the auth-service doesn't know the combination, and refuses an account that isn't staff
export async function logInAsStaff(email: string, password: string, fetchFn: typeof fetch = fetch): Promise<StaffLogin> {
	const response = await fetchFn(`${API_URL}/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email, password })
	});
	await checkRefused(response);
	const { token, user }: { token: string; user: { email: string; role: string } } = await response.json();
	if (!isStaff(user)) throw new RefusedError('This account is not a staff account', 403);
	return { email: user.email, token };
}

// Asks the auth-service whether a token is still a staff login: not expired, and its account still exists as staff
export async function isStaffToken(token: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
	const response = await fetchFn(`${API_URL}/auth/me`, { headers: bearer(token) });
	// 401: not a valid token (any more); 404: the account is gone
	if (response.status === 401 || response.status === 404) return false;
	await checkRefused(response);
	const { user }: { user: { role: string } } = await response.json();
	return isStaff(user);
}

// One of the webshop's order statuses. delay: the days it adds to the expected delivery.
export interface OrderStatus {
	id: number;
	label: string;
	description: string;
	delay: number;
}

// The labels the order flow uses, in the order an order goes through them (code/backend/webshop-service, OrderStatusService)
export const STATUS = {
	placed: 'placed',
	paymentDelayed: 'payment delayed',
	processed: 'processed',
	inTransit: 'in transit',
	delivered: 'delivered',
	received: 'received',
	issueReported: 'issue reported',
	returnRequested: 'return requested'
} as const;

// The webshop's own statuses, while the order is still at the webshop; 'processed' hands it to the warehouse
export const WEBSHOP_STATUSES: string[] = [STATUS.placed, STATUS.paymentDelayed, STATUS.processed];

export const hasStatus = (order: { status: { label: string } }, ...labels: string[]) =>
	labels.includes(order.status.label.trim().toLowerCase());

// What the customer can do with their order; the webshop-service checks the same rules
export const canConfirmReceipt = (order: { status: { label: string } }) => hasStatus(order, STATUS.inTransit, STATUS.delivered);
export const canReturn = (order: { status: { label: string } }) =>
	hasStatus(order, STATUS.delivered, STATUS.received, STATUS.issueReported);

// One product of an order. orderPartText is the text printed on a personalised product (color is the text colour).
export interface OrderPart {
	id: number;
	sku: string;
	quantity: number;
	product: Product;
	orderPartText?: { color: string; size: string; text: string } | null;
}

// An order as the webshop-service gives it. priceCents is the products only, without delivery.
// A delay a service reported on an order: DHL, PRINTZ, the warehouse, the webshop ('Webshop'), or Hong Kong
// ('Hong Kong') on the restocking of one of its products
export interface ReportedDelay {
	organization: string;
	days: number;
	// Why, e.g. 'stuck in customs'; null when the service didn't say
	reason: string | null;
}

// What the Control Tower knows about an order (US-042): the webshop-service asks it each time My orders or the
// order's page loads. null when the Control Tower can't be reached.
export interface OrderTracking {
	// The latest status change, by the webshop, the warehouse, DHL or PRINTZ, as they name it (e.g. 'road accident')
	latest: { status: string; organization: string; changedAt: string } | null;
	delays: ReportedDelay[];
}

export interface Order {
	id: number;
	customerId: number;
	// The customer's type when the order was placed (US-007)
	customerType: CustomerType;
	paymentMethod: string;
	priceCents: number;
	estimatedDelivery: string | null;
	createdAt: string;
	updatedAt: string;
	status: OrderStatus;
	orderParts: OrderPart[];
	customer?: Customer;
	// Only on My orders and an order's page
	tracking?: OrderTracking | null;
}

// Every status, in the order an order goes through them
export async function getOrderStatuses(fetchFn: typeof fetch = fetch): Promise<OrderStatus[]> {
	return readData(await fetchFn(`${API_URL}/webshop/order-statuses`));
}

// Every order, for the webshop's staff, with its customer
export async function getOrders(fetchFn: typeof fetch = fetch): Promise<Order[]> {
	return readData(await fetchFn(`${API_URL}/webshop/orders`));
}

// The orders of one customer, newest first
export async function getCustomerOrders(customerId: number, fetchFn: typeof fetch = fetch): Promise<Order[]> {
	return readData(await fetchFn(`${API_URL}/webshop/customers/${customerId}/orders`));
}

// One order, or null when the webshop-service has no order with this number
export async function getOrder(id: string, fetchFn: typeof fetch = fetch): Promise<Order | null> {
	const response = await fetchFn(`${API_URL}/webshop/orders/${encodeURIComponent(id)}`);
	// 404: no such order; 400: not even a valid order number (e.g. /orders/abc)
	if (response.status === 404 || response.status === 400) return null;
	return readData(response);
}

// Moves an order on to another status (the webshop's staff). The webshop-service tells the Control Tower, and
// reaching 'processed' hands the order to the warehouse. Throws its message when the move isn't allowed, or when the
// token isn't a staff login (any more).
export async function changeOrderStatus(
	orderId: number,
	statusId: number,
	staffToken: string,
	fetchFn: typeof fetch = fetch
): Promise<Order> {
	return readDataOrMessage(await sendToWebshop(fetchFn, `/orders/${orderId}/status`, { statusId }, staffToken));
}

// The customer confirms the order arrived complete and undamaged
export async function confirmReceipt(orderId: number, fetchFn: typeof fetch = fetch): Promise<Order> {
	return readDataOrMessage(await sendToWebshop(fetchFn, `/orders/${orderId}/confirm-receipt`));
}

// Returns some products (parts), or the whole order when parts is left out
export async function requestReturn(
	orderId: number,
	request: { reason: string; parts?: { orderPartId: number; quantity: number }[] },
	fetchFn: typeof fetch = fetch
): Promise<Order> {
	return readDataOrMessage(await sendToWebshop(fetchFn, `/orders/${orderId}/return`, request));
}

// One product in the cart, as POST /orders/place takes it. A personalised product has its color, size and text;
// a ready-made product has neither.
export interface PlaceOrderPart {
	sku: string;
	quantity: number;
	customization?: { color: string; size: string; text: string };
}

// What the confirmation shows (Order Custom Product, step 11)
export interface PlacedOrder {
	id: number;
	estimatedDelivery: string | null;
	status: OrderStatus;
}

// Places the order with all its products at once. The webshop-service saves it at 'placed'; paid by card or Wero it
// goes on to the warehouse straight away, paid by bank transfer it waits until the webshop's staff see the payment.
// Throws the webshop-service's error message when it refuses the order, e.g. a product that no longer exists.
export async function placeOrder(
	order: { customerId: number; paymentMethod: string; deliveryAddress: string; parts: PlaceOrderPart[] },
	fetchFn: typeof fetch = fetch
): Promise<PlacedOrder> {
	return readDataOrMessage(
		await fetchFn(`${API_URL}/webshop/orders/place`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(order)
		})
	);
}

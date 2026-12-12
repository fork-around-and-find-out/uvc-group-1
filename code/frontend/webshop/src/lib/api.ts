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

// Until the webshop has a working login, every order is placed for this seeded customer (Lukas, a B2B account)
export const DEMO_CUSTOMER_ID = 1;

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
}

// Places the order with all its products at once; the webshop-service saves it and sends it on to the warehouse.
// Throws the webshop-service's error message when it refuses the order, e.g. a product that no longer exists.
export async function placeOrder(
	order: { customerId: number; paymentMethod: string; deliveryAddress: string; parts: PlaceOrderPart[] },
	fetchFn: typeof fetch = fetch
): Promise<PlacedOrder> {
	const response = await fetchFn(`${API_URL}/webshop/orders/place`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(order)
	});
	if (!response.ok) {
		const body: { error?: { message?: string } | string } | null = await response.json().catch(() => null);
		const message = typeof body?.error === 'string' ? body.error : body?.error?.message;
		throw new Error(message ?? `The API gateway answered ${response.status}`);
	}
	return readData(response);
}

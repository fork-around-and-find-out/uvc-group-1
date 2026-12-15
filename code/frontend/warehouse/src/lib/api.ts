// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends each prefix on to its service: GET /warehouse/orders → warehouse-service GET /orders,
// GET /webshop/products → webshop-service GET /products.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// The rows of the warehouse-service, as its API sends them
export interface WarehouseStatus {
	id: number;
	label: string;
	description: string;
	// Extra days an order in this status takes
	delay: number;
}

// One product of an order; the id is the webshop's order part id
export interface WarehouseOrderPart {
	id: number;
	sku: string;
	quantity: number;
	// false while the stock doesn't cover it: it waits for the purchase order to arrive
	inStock: boolean;
}

export interface WarehouseOrder {
	// The GFU (webshop) order id, the same in every service
	id: number;
	parts: WarehouseOrderPart[];
	status: WarehouseStatus;
}

export interface StockLevel {
	sku: string;
	quantity: number;
	// At or below this the SKU is reordered from Hong Kong; null when there is no reorder point
	threshold: number | null;
}

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
}

const getList = async <T>(path: string, fetchFn: typeof fetch): Promise<T[]> =>
	readData(await fetchFn(`${API_URL}${path}`));

export const getOrders = (fetchFn: typeof fetch = fetch) => getList<WarehouseOrder>('/warehouse/orders', fetchFn);

// In the order an order goes through them
export const getStatuses = (fetchFn: typeof fetch = fetch) => getList<WarehouseStatus>('/warehouse/statuses', fetchFn);

export const getStock = (fetchFn: typeof fetch = fetch) => getList<StockLevel>('/warehouse/stock', fetchFn);

// POST /warehouse/orders/:id/status; the warehouse-service tells the Control Tower, and DHL at Ready for pickup
export async function changeStatus(orderId: number, statusId: number) {
	const response = await fetch(`${API_URL}/warehouse/orders/${orderId}/status`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ statusId: statusId })
	});
	await readData(response);
}

// A purchase order to Hong Kong, as the Control Tower keeps it (GET /control-tower/purchase-orders)
export interface PurchaseOrder {
	id: number;
	sku: string;
	quantity: number;
	// The customer order that waits for it; null when it only refills the stock
	orderId: number | null;
	// false while Hong Kong hasn't received the order yet
	sent: boolean;
	// The latest status: Hong Kong's, then DHL's, then 'Received' once the warehouse confirmed it; null until Hong Kong has it
	status: string | null;
	// As Hong Kong calculated it, plus DHL's delays, in CET; null until Hong Kong has it
	expectedArrival: string | null;
}

export const getPurchaseOrders = (fetchFn: typeof fetch = fetch) =>
	getList<PurchaseOrder>('/control-tower/purchase-orders', fetchFn);

// POST /warehouse/purchase-orders/:id/receive: the Control Tower gets 'Received', the stock goes up,
// and the orders that were waiting for it move to Picking
export async function confirmReception(purchaseOrderId: number) {
	const response = await fetch(`${API_URL}/warehouse/purchase-orders/${purchaseOrderId}/receive`, { method: 'POST' });
	await readData(response);
}

// The warehouse only knows SKUs; the product names come from the webshop's catalog, by SKU
export async function getProductNames(fetchFn: typeof fetch = fetch): Promise<Record<string, string>> {
	const products = await getList<{ sku: string; title: string }>('/webshop/products', fetchFn);
	return Object.fromEntries(products.map((product) => [product.sku, product.title]));
}

// Without the webshop the pages still open, with the SKUs but without product names
export async function productNamesOrNone(fetchFn: typeof fetch = fetch): Promise<Record<string, string> | null> {
	try {
		return await getProductNames(fetchFn);
	} catch (err) {
		console.error('The webshop did not answer, the product names are not shown:', err);
		return null;
	}
}
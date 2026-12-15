// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends each prefix on to its service: GET /printz/orders → printz-service GET /orders,
// GET /webshop/orders/1 → webshop-service GET /orders/1.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// A production status of the printz-service; delay is the days it adds to the delivery
export interface ApiPrintzStatus {
	id: number;
	label: string;
	description: string;
	delay: number;
}

// An order of the printz-service: it only knows the GFU (webshop) order number and its status
export interface ApiPrintzOrder {
	id: number;
	gfuOrderId: number;
	// US-014: B2B orders come first in the list the printz-service gives; older orders count as B2C
	customerType?: 'B2B' | 'B2C';
	status: ApiPrintzStatus;
}

// The products of a webshop order, with what to print on them
export interface WebshopOrderPart {
	sku: string;
	quantity: number;
	product: { title: string; customizable: boolean };
	// The text to print, in this colour; null for ready-made products
	orderPartText: { color: string; size: string; text: string } | null;
	// The image to print; null when there is none
	image: { path: string } | null;
}

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
}

export async function getPrintzOrders(fetchFn: typeof fetch = fetch): Promise<ApiPrintzOrder[]> {
	return readData(await fetchFn(`${API_URL}/printz/orders`));
}

// The statuses in the order a PRINTZ order goes through them
export async function getPrintzStatuses(fetchFn: typeof fetch = fetch): Promise<ApiPrintzStatus[]> {
	return readData(await fetchFn(`${API_URL}/printz/statuses`));
}

// POST /printz/orders/:id/status; the printz-service stores it, tells the Control Tower and,
// at Ready for Pickup, books DHL
export async function changePrintzStatus(orderId: number, statusId: number, fetchFn: typeof fetch = fetch) {
	await readData(
		await fetchFn(`${API_URL}/printz/orders/${orderId}/status`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ statusId })
		})
	);
}

// The products of one webshop order; null when the webshop has no order with this number
export async function getWebshopOrderParts(gfuOrderId: number, fetchFn: typeof fetch = fetch): Promise<WebshopOrderPart[] | null> {
	const response = await fetchFn(`${API_URL}/webshop/orders/${gfuOrderId}`);
	if (response.status === 404) return null;
	const order: { orderParts: WebshopOrderPart[] } = await readData(response);
	return order.orderParts;
}

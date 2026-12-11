// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends /dhl/* on to the dhl-service: GET /dhl/orders → dhl-service GET /orders.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// A status of the dhl-service, e.g. { label: "staff shortage", delayDays: 2 }
export interface ApiDhlStatus {
	id: number;
	label: string;
	description: string;
	// How many days this status delays the delivery
	delayDays: number;
}

// An order of the dhl-service, as its API sends it: weight in grams, dimensions in millimetres
export interface ApiDhlOrder {
	id: number;
	// The order id in the webshop, the same in every service
	gfuOrderId: number;
	// e.g. "Hong Kong - warehouse"
	route: string;
	weightGrams: number;
	heightMillimeters: number;
	widthMillimeters: number;
	depthMillimeters: number;
	fragile: boolean;
	orderStatus: ApiDhlStatus;
}

// Every service wraps its answer in { meta, data }, and an error in { meta, error: { message } }
async function readData<T>(response: Response): Promise<T> {
	const body: { data?: T; error?: { message?: string } } = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(body.error?.message ?? `The API gateway answered ${response.status}`);
	return body.data as T;
}

export async function getOrders(fetchFn: typeof fetch = fetch): Promise<ApiDhlOrder[]> {
	return readData(await fetchFn(`${API_URL}/dhl/orders`));
}

export async function getStatuses(fetchFn: typeof fetch = fetch): Promise<ApiDhlStatus[]> {
	return readData(await fetchFn(`${API_URL}/dhl/statuses`));
}

// The dhl-service saves the new status and passes the change on to the Control Tower
export async function changeOrderStatus(
	orderId: number,
	statusId: number,
	fetchFn: typeof fetch = fetch
): Promise<ApiDhlOrder> {
	return readData(
		await fetchFn(`${API_URL}/dhl/orders/${orderId}/status`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ statusId })
		})
	);
}

// Talks to the API gateway, which forwards /hong-kong/* to the hong-kong-service and /webshop/* to the webshop-service.
// Every response is wrapped as { meta, data }; these helpers return the data part.

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

type Fetch = typeof fetch;

// What the hong-kong-service returns for GET /hong-kong/orders
export interface ApiOrder {
	id: number;
	gfuOrderId: number;
	sku: string;
	quantity: number;
	statusId: number;
	status: ApiStatus;
	// Extra days Hong Kong reported on top of the normal delivery time
	delayDays: number;
	// In CET, e.g. "2026-12-25T13:00:00+01:00"; null for orders from before it was calculated
	expectedArrival: string | null;
}

// GET /hong-kong/statuses; delay is the number of extra days an order in this status takes
export interface ApiStatus {
	id: number;
	label: string;
	description: string;
	delay: number;
}

// The fields we use from GET /webshop/products
export interface ApiProduct {
	sku: string;
	title: string;
}

// The fields we use from GET /control-tower/purchase-orders: the latest status of each order we got from GIFTS-4-U,
// also after we are done with it
export interface ApiPurchaseOrder {
	// Our gfuOrderId
	id: number;
	status: string | null;
}

async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) {
		throw new Error(`${response.url} answered ${response.status}`);
	}
	const body = (await response.json()) as { data: T };
	return body.data;
}

const getList = async <T>(path: string, fetchFn: Fetch) => readData<T[]>(await fetchFn(`${API_URL}${path}`));

export const getOrders = (fetchFn: Fetch) => getList<ApiOrder>('/hong-kong/orders', fetchFn);
export const getStatuses = (fetchFn: Fetch) => getList<ApiStatus>('/hong-kong/statuses', fetchFn);
export const getProducts = (fetchFn: Fetch) => getList<ApiProduct>('/webshop/products', fetchFn);

export const getPurchaseOrders = (fetchFn: Fetch) => getList<ApiPurchaseOrder>('/control-tower/purchase-orders', fetchFn);

// Sends a JSON body with POST and throws when the service says no
async function post(path: string, body: object) {
	const response = await fetch(`${API_URL}${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	await readData(response);
}

// POST /hong-kong/orders/:id/status; a delay is sent with the status change,
// and its days are added to the delay already reported
export async function changeStatus(orderId: number, statusId: number, delayDays?: number) {
	await post(`/hong-kong/orders/${orderId}/status`, { statusId: statusId, delayDays: delayDays });
}

// POST /hong-kong/orders/:id/exceptions; the delay is added to the order's expected arrival
export async function reportException(orderId: number, exception: { type: string; description: string; delayDays: number }) {
	await post(`/hong-kong/orders/${orderId}/exceptions`, exception);
}

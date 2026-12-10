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

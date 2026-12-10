// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends /dhl/* on to the dhl-service: GET /dhl/orders → dhl-service GET /orders.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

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
	// e.g. { label: "received", delayDays: 0 }
	orderStatus: { id: number; label: string; description: string; delayDays: number };
}

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
}

export async function getOrders(fetchFn: typeof fetch = fetch): Promise<ApiDhlOrder[]> {
	return readData(await fetchFn(`${API_URL}/dhl/orders`));
}

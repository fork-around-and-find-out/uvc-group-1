// Talks to the backend. Every request goes through the API gateway (code/backend/api-gateway-service),
// which sends each prefix on to its service: GET /warehouse/stock → warehouse-service GET /stock.
// The same helpers as on feature/135-webshop-stock-level, so the two branches fit together.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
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

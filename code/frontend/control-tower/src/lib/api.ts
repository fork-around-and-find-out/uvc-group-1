// Talks to the control-tower-service. Every request goes through the API gateway
// (code/backend/api-gateway-service), which sends /control-tower/* on to the service:
// GET /control-tower/orders → control-tower-service GET /orders.

// Set VITE_API_URL (e.g. in a .env file) to use a gateway somewhere else
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const CONTROL_TOWER_URL = `${API_URL}/control-tower`;

// The rows of the control-tower-service, as its API sends them (dates are ISO strings)
export interface ApiOrganization {
	id: number;
	name: string;
}

export interface ApiOrder {
	id: number;
	customer: number;
	// The id of the organization that has the order right now
	currentOwner: number;
	status: string;
	estimatedDeliveryTime: string;
}

export interface ApiTask {
	id: number;
	orderId: number;
	description: string;
	action: string;
}

export interface ApiStatusChange {
	id: number;
	orderId: number;
	// The id of the organization that changed the status
	author: number;
	lastStatus: string;
	newStatus: string;
	changedAt: string;
}

export interface ControlTowerData {
	organizations: ApiOrganization[];
	orders: ApiOrder[];
	tasks: ApiTask[];
	statusChanges: ApiStatusChange[];
}

// Every service wraps its answer in { meta, data }
async function readData<T>(response: Response): Promise<T> {
	if (!response.ok) throw new Error(`The API gateway answered ${response.status}`);
	const body: { data: T } = await response.json();
	return body.data;
}

const getList = async <T>(path: string, fetchFn: typeof fetch): Promise<T[]> =>
	readData(await fetchFn(`${CONTROL_TOWER_URL}${path}`));

// Everything the Control Tower shows, fetched at the same time
export async function getControlTowerData(fetchFn: typeof fetch = fetch): Promise<ControlTowerData> {
	const [organizations, orders, tasks, statusChanges] = await Promise.all([
		getList<ApiOrganization>('/organizations', fetchFn),
		getList<ApiOrder>('/orders', fetchFn),
		getList<ApiTask>('/tasks', fetchFn),
		getList<ApiStatusChange>('/status-changes', fetchFn)
	]);
	return { organizations, orders, tasks, statusChanges };
}

// The customers and orders of the webshop-service. A Control Tower order has the same id as its webshop order,
// and its customer is a webshop customer id; the webshop has their details and what was ordered.
export interface WebshopCustomer {
	id: number;
	username: string;
	email: string;
	phone: string;
	type: 'B2B' | 'B2C';
}

export interface WebshopOrder {
	id: number;
	customerId: number;
	// When the customer placed the order
	createdAt?: string;
	orderParts: { sku: string; quantity: number; product: { title: string } }[];
}

export interface WebshopData {
	customers: WebshopCustomer[];
	orders: WebshopOrder[];
}

export async function getWebshopData(fetchFn: typeof fetch = fetch): Promise<WebshopData> {
	const get = async <T>(path: string): Promise<T[]> => readData(await fetchFn(`${API_URL}/webshop${path}`));
	const [customers, orders] = await Promise.all([get<WebshopCustomer>('/customers'), get<WebshopOrder>('/orders')]);
	return { customers, orders };
}

// A shipment of the dhl-service (it calls them orders), as its API sends it.
// gfuOrderId is the order id in the webshop, the same as the Control Tower order id.
export interface ApiDhlShipment {
	id: number;
	gfuOrderId: number;
	// "Hong Kong - warehouse", "warehouse - PRINTZ" or "PRINTZ - customer"
	route: string;
	// The latest DHL status, e.g. { label: "shipped" }
	orderStatus: { id: number; label: string };
	// When DHL expects to be at the end of this route; null until DHL is on its way
	expectedDeliveryDate: string | null;
}

// All shipments of the dhl-service: GET /dhl/orders → dhl-service GET /orders
export async function getDhlShipments(fetchFn: typeof fetch = fetch): Promise<ApiDhlShipment[]> {
	return readData(await fetchFn(`${API_URL}/dhl/orders`));
}

// A production order of the printz-service, as its API sends it. PRINTZ prints every product of the webshop order
// under it, but only keeps one SKU itself; the other products and the quantities are in the webshop order.
export interface ApiPrintzOrder {
	id: number;
	// The order id in the webshop, the same as the Control Tower order id
	gfuOrderId: number;
	sku: string;
	// The latest PRINTZ status, e.g. { label: "In Production" }
	status: { id: number; label: string };
}

// All production orders of the printz-service: GET /printz/orders → printz-service GET /orders
export async function getPrintzOrders(fetchFn: typeof fetch = fetch): Promise<ApiPrintzOrder[]> {
	return readData(await fetchFn(`${API_URL}/printz/orders`));
}

// The stock of one product, as the control-tower-service passes it on from the warehouse
export interface ApiStockItem {
	sku: string;
	// Units in the warehouse now
	quantity: number;
	// The re-order threshold the CEO set; 0 until it is set
	threshold: number;
}

// Every product's stock level and re-order threshold: GET /control-tower/stock
export async function getStock(fetchFn: typeof fetch = fetch): Promise<ApiStockItem[]> {
	return readData(await fetchFn(`${CONTROL_TOWER_URL}/stock`));
}

// A delay an organisation reported on an order, as the control-tower-service saved it
export interface ApiDelay {
	id: number;
	orderId: number;
	// The purchase order it was reported on, when the order waits for that stock; null for a delay of the order itself
	purchaseOrderId: number | null;
	// The organisation that reported it, e.g. "DHL"
	author: string;
	days: number;
	// Why, e.g. "stuck in customs"; null when the organisation didn't say
	reason: string | null;
	reportedAt: string;
}

export async function getDelays(fetchFn: typeof fetch = fetch): Promise<ApiDelay[]> {
	return readData(await fetchFn(`${CONTROL_TOWER_URL}/delays`));
}

// The product names of the webshop, by SKU; the warehouse only knows SKUs
export async function getProductTitles(fetchFn: typeof fetch = fetch): Promise<Record<string, string>> {
	const products: { sku: string; title: string }[] = await readData(await fetchFn(`${API_URL}/webshop/products`));
	return Object.fromEntries(products.map(({ sku, title }) => [sku, title]));
}

// The size and weight of what DHL brings from Hong Kong, by purchase order number: on this route a shipment's
// gfuOrderId is the number of the purchase order
export type Parcels = Record<number, { heightMm: number; widthMm: number; depthMm: number; weightGrams: number }>;

export async function getParcelsFromHongKong(fetchFn: typeof fetch = fetch): Promise<Parcels> {
	const route = encodeURIComponent('Hong Kong - warehouse');
	const shipments: {
		gfuOrderId: number;
		heightMillimeters: number;
		widthMillimeters: number;
		depthMillimeters: number;
		weightGrams: number;
	}[] = await readData(await fetchFn(`${API_URL}/dhl/orders?route=${route}`));
	return Object.fromEntries(
		shipments.map((shipment) => [
			shipment.gfuOrderId,
			{
				heightMm: shipment.heightMillimeters,
				widthMm: shipment.widthMillimeters,
				depthMm: shipment.depthMillimeters,
				weightGrams: shipment.weightGrams
			}
		])
	);
}

// Saves the re-order threshold of one product. Throws the backend's own message when it is refused,
// e.g. an unknown SKU or a warehouse that can't be reached.
export async function setStockThreshold(sku: string, threshold: number, fetchFn: typeof fetch = fetch): Promise<ApiStockItem> {
	const response = await fetchFn(`${CONTROL_TOWER_URL}/stock/${encodeURIComponent(sku)}`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ threshold })
	});
	if (!response.ok) {
		const body: { error?: { message?: string } } | null = await response.json().catch(() => null);
		throw new Error(body?.error?.message ?? `The API gateway answered ${response.status}`);
	}
	return readData(response);
}

// Resolving a task deletes it from the control-tower-service.
// A 404 means it is already gone (e.g. resolved in another tab), which is fine too.
export async function deleteTask(id: number, fetchFn: typeof fetch = fetch): Promise<void> {
	const response = await fetchFn(`${CONTROL_TOWER_URL}/tasks/${id}`, { method: 'DELETE' });
	if (response.status === 404) return;
	await readData(response);
}

// A product whose stock went to or below its re-order threshold, as the control-tower-service saved it
export interface ApiStockTask {
	id: number;
	sku: string;
	// The stock right after the change, and the threshold it went to or below
	quantity: number;
	threshold: number;
	// The purchase order that refills it; null when there is none yet
	purchaseOrderId: number | null;
	createdAt: string;
}

// The open stock tasks: GET /control-tower/stock-tasks
export async function getStockTasks(fetchFn: typeof fetch = fetch): Promise<ApiStockTask[]> {
	return readData(await fetchFn(`${CONTROL_TOWER_URL}/stock-tasks`));
}

// Resolving a stock task deletes it, like a task. A 404 means it is already gone, which is fine too
export async function deleteStockTask(id: number, fetchFn: typeof fetch = fetch): Promise<void> {
	const response = await fetchFn(`${CONTROL_TOWER_URL}/stock-tasks/${id}`, { method: 'DELETE' });
	if (response.status === 404) return;
	await readData(response);
}
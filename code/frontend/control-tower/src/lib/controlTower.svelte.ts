// The orders, tasks and status changes from the control-tower-service, shared by every page, with the customer
// details and the products of each order from the webshop-service, the shipments of the dhl-service, the production
// orders of the printz-service and the stock of the warehouse.
// The root layout loads them when the Control Tower opens (routes/+layout.ts) and again every 5 seconds
// (routes/+layout.svelte); resolving a task deletes it in the backend and removes it from the Dashboard,
// the Tasks page and the organisation pages at once.
import {
	deleteTask,
	getControlTowerData,
	getDelays,
	getDhlShipments,
	getPrintzOrders,
	getStock,
	getWebshopData,
	type ApiDelay,
	type ApiDhlShipment,
	type ApiPrintzOrder,
	type ApiStockItem,
	type ControlTowerData,
	type WebshopData
} from './api.ts';
import type { Customer, PartnerId } from './sampleData.ts';

export interface OrderItem {
	sku: string;
	product: string;
	quantity: number;
}

export interface OrderView {
	id: number;
	customerId: number;
	// From the webshop; null when the webshop doesn't know the customer or can't be reached
	customer: Customer | null;
	// What was ordered, from the webshop; empty when the webshop doesn't have the order
	items: OrderItem[];
	ownerName: string;
	// The organisation page of the current owner; undefined for owners without one (Warehouse, Webshop)
	partner: PartnerId | undefined;
	// "In transit" for IN_TRANSIT
	status: string;
	estimatedDelivery: string;
	// The customer has it: DHL delivered it, or the customer confirmed that it arrived
	delivered: boolean;
	// Projected late (#268): whole days the order will arrive after its deadline, 5 days after it was placed;
	// 0 when it will be on time or is delivered
	daysLate: number;
	// Overdue: its estimated delivery time has passed and the customer doesn't have it yet
	overdue: boolean;
}

export interface TaskView {
	id: number;
	orderId: number;
	description: string;
	// "Pack" for PACK
	action: string;
	customer: Customer | null;
	// The organisation that has the task's order right now
	ownerName: string;
	partner: PartnerId | undefined;
	// The status of the task's order right now
	status: string;
	// The order is projected late (#268)
	orderLate: boolean;
	// The order is overdue: past its estimated delivery time and not delivered
	orderOverdue: boolean;
}

export interface UpdateView {
	id: number;
	orderId: number;
	authorName: string;
	// null when there is nothing to tell: it had no status yet, or the next organisation gave it the same one
	lastStatus: string | null;
	newStatus: string;
	changedAt: string;
}

export interface ShipmentView {
	id: number;
	// The Control Tower (and webshop) order number
	orderId: number;
	// "Hong Kong → Warehouse"
	route: string;
	// The latest DHL status: "Shipped" for "shipped"
	status: string;
	// To the customer: the estimated delivery time of the Control Tower order, as on the Orders page. On the other
	// routes: when DHL expects to arrive there; null until DHL is on its way
	expectedDelivery: string | null;
	// Only the route from Hong Kong crosses a border; the other routes stay in the Netherlands
	international: boolean;
}

export interface ProductionOrderView {
	// PRINTZ's own number
	id: number;
	// The Control Tower (and webshop) order number
	orderId: number;
	// The one SKU PRINTZ keeps, shown when the webshop doesn't have the order
	sku: string;
	// What PRINTZ prints: every product of the webshop order; empty when the webshop doesn't have the order
	items: OrderItem[];
	// The latest PRINTZ status: "In production" for "In Production"
	status: string;
	// The estimated delivery time of the Control Tower order; null when the Control Tower doesn't have the order
	expectedDelivery: string | null;
}

export const controlTower = $state({
	status: 'loading' as 'loading' | 'ready' | 'failed',
	// When the data was loaded, shown at the top of every page
	loadedAt: null as Date | null,
	// A problem to show above the page, e.g. the backend can't be reached
	error: null as string | null,
	// A task that could not be resolved. Apart from error, so the next refresh doesn't take the message away
	taskError: null as string | null,
	orders: [] as OrderView[],
	// Tasks for business (B2B) customers first, then those of late orders
	tasks: [] as TaskView[],
	// Newest first
	updates: [] as UpdateView[],
	// Hong Kong → Warehouse first, then Warehouse → PRINTZ, then PRINTZ → Customer
	shipments: [] as ShipmentView[],
	// The dhl-service couldn't be reached, so the DHL page has no shipments
	shipmentsFailed: false,
	productionOrders: [] as ProductionOrderView[],
	// The printz-service couldn't be reached, so the PRINTZ page has no production orders
	productionOrdersFailed: false,
	// Every product's stock level and re-order threshold
	stock: [] as ApiStockItem[],
	// The warehouse couldn't be reached, so the Dashboard has no stock to watch
	stockFailed: false,
	// Every delay an organisation reported, newest first, for the delay alerts (US-026)
	delays: [] as ApiDelay[]
});

// How often an open page gets the latest data
export const REFRESH_MS = 5000;

const DAY_MS = 24 * 60 * 60 * 1000;

// An order should be with the customer 5 days after it was placed (#268)
export const DELIVERY_DAYS = 5;

// Projected late (#268): how many whole days after its deadline (5 days after it was placed) the order will arrive.
// It arrives at its estimated delivery time, or later if that has passed and it still isn't there.
// Without the order date (the webshop can't be reached) it is late once the estimated delivery time has passed.
export function projectedDaysLate(estimatedDelivery: string, orderedAt: string | undefined, now: Date) {
	const arrival = Math.max(new Date(estimatedDelivery).getTime(), now.getTime());
	const deadline = orderedAt ? new Date(orderedAt).getTime() + DELIVERY_DAYS * DAY_MS : new Date(estimatedDelivery).getTime();
	const lateMs = arrival - deadline;
	return lateMs <= 0 ? 0 : Math.ceil(lateMs / DAY_MS);
}

// How urgent a task is: High for business customers and for orders that are really overdue.
// Projected late orders are Medium: they may still be on time for the customer, and many orders
// waiting on stock would otherwise all be High (#268)
export function taskUrgency(task: Pick<TaskView, 'orderOverdue' | 'customer'>): 'High' | 'Medium' {
	return task.orderOverdue || task.customer?.type === 'B2B' ? 'High' : 'Medium';
}

// All times are shown in CET, wherever the browser is
const TIME_ZONE = 'Europe/Amsterdam';

// "2026-12-01T10:30:00.000Z" → "01 Dec 2026"
export function formatDay(iso: string) {
	return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TIME_ZONE });
}

// "2026-12-01T10:30:00.000Z" → "01 Dec 11:30"
export function formatDayAndTime(iso: string | Date) {
	return new Date(iso).toLocaleString('en-GB', {
		day: '2-digit',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: TIME_ZONE
	});
}

// IN_TRANSIT → "In transit"
export function formatStatus(status: string) {
	const words = status.replaceAll('_', ' ').toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

// The organisation page for an organization of the control-tower-service, found by its name
export function partnerFor(name: string): PartnerId | undefined {
	const lower = name.toLowerCase();
	if (lower.includes('hong kong')) return 'hong-kong';
	if (lower.includes('printz')) return 'printz';
	if (lower.includes('dhl')) return 'dhl';
	return undefined;
}

// The webshop's statuses after the customer has the order: they confirmed it arrived, reported an issue or asked to
// return it (#247). The warehouse and PRINTZ have a 'Received' too, but that is for an order that just came in there.
const WITH_CUSTOMER = ['received', 'issue reported', 'return requested'];

// Whether the customer has the order, so it is delivered and can't be late anymore
export function isDelivered(status: string, ownerName: string) {
	const label = status.toLowerCase();
	return label === 'delivered' || (WITH_CUSTOMER.includes(label) && ownerName === 'Webshop');
}

// DHL's last route, the only one that ends at the customer
const CUSTOMER_ROUTE = 'PRINTZ → Customer';
// The routes in the order goods travel them
const ROUTE_ORDER = ['Hong Kong → Warehouse', 'Warehouse → PRINTZ', CUSTOMER_ROUTE];

// "Hong Kong - warehouse" → "Hong Kong → Warehouse"
export function formatRoute(route: string) {
	return route
		.split(' - ')
		.map((place) => place.charAt(0).toUpperCase() + place.slice(1))
		.join(' → ');
}

function routeRank(route: string) {
	const index = ROUTE_ORDER.indexOf(route);
	return index === -1 ? ROUTE_ORDER.length : index;
}

// Turns the rows of the control-tower-service into what the pages show, with the customers and products
// from the webshop-service, the shipments of the dhl-service, the production orders of the printz-service and the
// stock of the warehouse (null when that service couldn't be reached)
export function showData(
	data: ControlTowerData,
	webshop: WebshopData | null,
	dhl: ApiDhlShipment[] | null,
	printz: ApiPrintzOrder[] | null,
	stock: ApiStockItem[] | null,
	now = new Date()
) {
	const customers = new Map(
		(webshop?.customers ?? []).map((c): [number, Customer] => [c.id, { name: c.username, type: c.type, email: c.email, phone: c.phone }])
	);
	const webshopOrders = new Map((webshop?.orders ?? []).map((order) => [order.id, order]));
	const organizationName = new Map(data.organizations.map((org) => [org.id, org.name]));
	const nameOf = (id: number) => organizationName.get(id) ?? `Organisation #${id}`;

	const orders: OrderView[] = data.orders
		.map((order) => {
			const ownerName = nameOf(order.currentOwner);
			const webshopOrder = webshopOrders.get(order.id);
			const delivered = isDelivered(order.status, ownerName);
			return {
				id: order.id,
				customerId: order.customer,
				customer: customers.get(order.customer) ?? null,
				items: (webshopOrder?.orderParts ?? []).map((part) => ({
					sku: part.sku,
					product: part.product.title,
					quantity: part.quantity
				})),
				ownerName,
				partner: partnerFor(ownerName),
				status: formatStatus(order.status),
				estimatedDelivery: order.estimatedDeliveryTime,
				delivered,
				daysLate: delivered ? 0 : projectedDaysLate(order.estimatedDeliveryTime, webshopOrder?.createdAt, now),
				overdue: !delivered && new Date(order.estimatedDeliveryTime).getTime() < now.getTime()
			};
		})
		.sort((a, b) => a.estimatedDelivery.localeCompare(b.estimatedDelivery));
	const orderById = new Map(orders.map((order) => [order.id, order]));

	const tasks: TaskView[] = data.tasks
		.map((task) => {
			const order = orderById.get(task.orderId);
			return {
				id: task.id,
				orderId: task.orderId,
				description: task.description,
				action: formatStatus(task.action),
				customer: order?.customer ?? null,
				ownerName: order?.ownerName ?? 'Unknown',
				partner: order?.partner,
				status: order?.status ?? 'Unknown',
				orderLate: (order?.daysLate ?? 0) > 0,
				orderOverdue: order?.overdue ?? false
			};
		})
		.sort(
			(a, b) =>
				Number(b.customer?.type === 'B2B') - Number(a.customer?.type === 'B2B') ||
				Number(b.orderOverdue) - Number(a.orderOverdue) ||
				Number(b.orderLate) - Number(a.orderLate) ||
				a.orderId - b.orderId ||
				a.id - b.id
		);

	const updates: UpdateView[] = data.statusChanges
		.map((change) => ({
			id: change.id,
			orderId: change.orderId,
			authorName: nameOf(change.author),
			// 'NONE' is what the services send for an order's first status
			lastStatus: ['NONE', change.newStatus].includes(change.lastStatus) ? null : formatStatus(change.lastStatus),
			newStatus: formatStatus(change.newStatus),
			changedAt: change.changedAt
		}))
		.sort((a, b) => b.changedAt.localeCompare(a.changedAt));

	const shipments: ShipmentView[] = (dhl ?? [])
		.map((shipment) => {
			const route = formatRoute(shipment.route);
			const order = route === CUSTOMER_ROUTE ? orderById.get(shipment.gfuOrderId) : undefined;
			return {
				id: shipment.id,
				orderId: shipment.gfuOrderId,
				route,
				status: formatStatus(shipment.orderStatus.label),
				expectedDelivery: order?.estimatedDelivery ?? shipment.expectedDeliveryDate,
				international: shipment.route.toLowerCase().startsWith('hong kong')
			};
		})
		.sort((a, b) => routeRank(a.route) - routeRank(b.route) || a.orderId - b.orderId || a.id - b.id);

	const productionOrders: ProductionOrderView[] = (printz ?? []).map((order) => ({
		id: order.id,
		orderId: order.gfuOrderId,
		sku: order.sku,
		items: orderById.get(order.gfuOrderId)?.items ?? [],
		status: formatStatus(order.status.label),
		expectedDelivery: orderById.get(order.gfuOrderId)?.estimatedDelivery ?? null
	}));

	Object.assign(controlTower, {
		status: 'ready',
		loadedAt: now,
		error: webshop ? null : 'The webshop could not be reached, so customer details and products are not shown.',
		orders,
		tasks,
		updates,
		shipments,
		shipmentsFailed: dhl === null,
		productionOrders,
		productionOrdersFailed: printz === null,
		stock: stock ?? [],
		stockFailed: stock === null
	});
}

// How many tasks were resolved, so a refresh can tell that its list of tasks is out of date
let resolvedTasks = 0;

// Loads everything from the control-tower-service, the webshop-service, the dhl-service, the printz-service and
// the warehouse at the same time. When the control tower can't be reached the pages still open, empty, and say so;
// without the webshop they show the orders and tasks without customer details and products,
// and without DHL, PRINTZ or the warehouse only the page or card with their data is empty and says so.
export async function loadControlTower(fetchFn: typeof fetch = fetch) {
	const resolvedBefore = resolvedTasks;
	const webshopRequest = getWebshopData(fetchFn).catch((err) => {
		console.error('Could not load the customers and products from the webshop:', err);
		return null;
	});
	const dhlRequest = getDhlShipments(fetchFn).catch((err) => {
		console.error('Could not load the shipments from DHL:', err);
		return null;
	});
	const printzRequest = getPrintzOrders(fetchFn).catch((err) => {
		console.error('Could not load the production orders from PRINTZ:', err);
		return null;
	});
	const stockRequest = getStock(fetchFn).catch((err) => {
		console.error('Could not load the stock from the warehouse:', err);
		return null;
	});
	// Without the delays the pages still work, they just have no delay alerts
	const delaysRequest = getDelays(fetchFn).catch((err) => {
		console.error('Could not load the delays:', err);
		return [];
	});
	try {
		const data = await getControlTowerData(fetchFn);
		const [webshop, dhl, printz, stock, delays] = await Promise.all([
			webshopRequest,
			dhlRequest,
			printzRequest,
			stockRequest,
			delaysRequest
		]);
		// A task was resolved while this was loading, so it may still be in this data: the next refresh has the right list
		if (resolvedTasks !== resolvedBefore) return;
		showData(data, webshop, dhl, printz, stock);
		// The control-tower-service sends them oldest first
		controlTower.delays = [...delays].reverse();
	} catch (err) {
		console.error('Could not load the Control Tower data:', err);
		Object.assign(controlTower, {
			status: 'failed',
			loadedAt: null,
			orders: [],
			tasks: [],
			updates: [],
			shipments: [],
			shipmentsFailed: false,
			productionOrders: [],
			productionOrdersFailed: false,
			stock: [],
			// The stock comes through the control tower, so it is missing too
			stockFailed: true,
			delays: [],
			error: 'The control tower backend could not be reached, so no orders or tasks are shown. Is the backend running?'
		});
	}
}

// Loads everything again every 5 seconds, so every page that is open shows the latest orders, tasks and shipments.
// Returns the function that stops it.
export function keepRefreshing(fetchFn: typeof fetch = fetch) {
	let busy = false;
	const timer = setInterval(async () => {
		// The last one is still running, e.g. because a service is slow
		if (busy) return;
		busy = true;
		await loadControlTower(fetchFn);
		busy = false;
	}, REFRESH_MS);
	return () => clearInterval(timer);
}

// Deletes the task in the control-tower-service, then removes it from every page
export async function resolveTask(id: number, fetchFn: typeof fetch = fetch) {
	try {
		await deleteTask(id, fetchFn);
	} catch (err) {
		console.error(`Could not resolve task ${id}:`, err);
		controlTower.taskError = 'The task could not be resolved. Please try again.';
		return;
	}
	resolvedTasks++;
	const index = controlTower.tasks.findIndex((task) => task.id === id);
	if (index !== -1) controlTower.tasks.splice(index, 1);
	controlTower.taskError = null;
}

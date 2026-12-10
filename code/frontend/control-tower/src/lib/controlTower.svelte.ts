// The orders, tasks and status changes from the control-tower-service, shared by every page, with the customer
// details and the products of each order from the webshop-service.
// The root layout (routes/+layout.ts) loads them once when the Control Tower opens; resolving a task
// deletes it in the backend and removes it from the Dashboard, the Tasks page and the organisation pages at once.
import { deleteTask, getControlTowerData, getWebshopData, type ControlTowerData, type WebshopData } from './api.ts';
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
	// Whole days past the estimated delivery time; 0 when the order is on time or delivered
	daysLate: number;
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
	orderLate: boolean;
}

export interface UpdateView {
	id: number;
	orderId: number;
	authorName: string;
	lastStatus: string;
	newStatus: string;
	changedAt: string;
}

export const controlTower = $state({
	status: 'loading' as 'loading' | 'ready' | 'failed',
	// When the data was loaded, shown at the top of every page
	loadedAt: null as Date | null,
	// A problem to show above the page, e.g. the backend can't be reached
	error: null as string | null,
	orders: [] as OrderView[],
	// Tasks for business (B2B) customers first, then those of late orders
	tasks: [] as TaskView[],
	// Newest first
	updates: [] as UpdateView[]
});

const DAY_MS = 24 * 60 * 60 * 1000;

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

// Turns the rows of the control-tower-service into what the pages show, with the customers and products
// from the webshop-service (null when the webshop couldn't be reached)
export function showData(data: ControlTowerData, webshop: WebshopData | null, now = new Date()) {
	const customers = new Map(
		(webshop?.customers ?? []).map((c): [number, Customer] => [c.id, { name: c.username, type: c.type, email: c.email, phone: c.phone }])
	);
	const webshopOrders = new Map((webshop?.orders ?? []).map((order) => [order.id, order]));
	const organizationName = new Map(data.organizations.map((org) => [org.id, org.name]));
	const nameOf = (id: number) => organizationName.get(id) ?? `Organisation #${id}`;

	const orders: OrderView[] = data.orders
		.map((order) => {
			const ownerName = nameOf(order.currentOwner);
			const overdueMs = now.getTime() - new Date(order.estimatedDeliveryTime).getTime();
			const delivered = order.status.toUpperCase() === 'DELIVERED';
			return {
				id: order.id,
				customerId: order.customer,
				customer: customers.get(order.customer) ?? null,
				items: (webshopOrders.get(order.id)?.orderParts ?? []).map((part) => ({
					sku: part.sku,
					product: part.product.title,
					quantity: part.quantity
				})),
				ownerName,
				partner: partnerFor(ownerName),
				status: formatStatus(order.status),
				estimatedDelivery: order.estimatedDeliveryTime,
				daysLate: delivered || overdueMs <= 0 ? 0 : Math.ceil(overdueMs / DAY_MS)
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
				orderLate: (order?.daysLate ?? 0) > 0
			};
		})
		.sort(
			(a, b) =>
				Number(b.customer?.type === 'B2B') - Number(a.customer?.type === 'B2B') ||
				Number(b.orderLate) - Number(a.orderLate) ||
				a.orderId - b.orderId ||
				a.id - b.id
		);

	const updates: UpdateView[] = data.statusChanges
		.map((change) => ({
			id: change.id,
			orderId: change.orderId,
			authorName: nameOf(change.author),
			lastStatus: formatStatus(change.lastStatus),
			newStatus: formatStatus(change.newStatus),
			changedAt: change.changedAt
		}))
		.sort((a, b) => b.changedAt.localeCompare(a.changedAt));

	Object.assign(controlTower, {
		status: 'ready',
		loadedAt: now,
		error: webshop ? null : 'The webshop could not be reached, so customer details and products are not shown.',
		orders,
		tasks,
		updates
	});
}

// Loads everything from the control-tower-service and the webshop-service at the same time.
// When the control tower can't be reached the pages still open, empty, and say so;
// without the webshop they show the orders and tasks without customer details and products.
export async function loadControlTower(fetchFn: typeof fetch = fetch) {
	const webshopRequest = getWebshopData(fetchFn).catch((err) => {
		console.error('Could not load the customers and products from the webshop:', err);
		return null;
	});
	try {
		showData(await getControlTowerData(fetchFn), await webshopRequest);
	} catch (err) {
		console.error('Could not load the Control Tower data:', err);
		Object.assign(controlTower, {
			status: 'failed',
			loadedAt: null,
			orders: [],
			tasks: [],
			updates: [],
			error: 'The control tower backend could not be reached, so no orders or tasks are shown. Is the backend running?'
		});
	}
}

// Deletes the task in the control-tower-service, then removes it from every page
export async function resolveTask(id: number, fetchFn: typeof fetch = fetch) {
	try {
		await deleteTask(id, fetchFn);
	} catch (err) {
		console.error(`Could not resolve task ${id}:`, err);
		controlTower.error = 'The task could not be resolved. Please try again.';
		return;
	}
	const index = controlTower.tasks.findIndex((task) => task.id === id);
	if (index !== -1) controlTower.tasks.splice(index, 1);
	controlTower.error = null;
}

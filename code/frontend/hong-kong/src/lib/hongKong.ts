// The purchase orders GIFTS-4-U sent to Hong Kong Novelty Goods Inc., as the page shows them.
// Orders and statuses come from the hong-kong-service; product names come from the webshop, matched on SKU.
// Stock is not shown: as Mike said, we only model what is connected to GIFTS-4-U.
import type { ApiOrder, ApiProduct, ApiPurchaseOrder, ApiStatus } from './api.ts';

// The exceptions Hong Kong can report on an order
export const EXCEPTION_TYPES = ['Out of stock', 'Unable to fulfil', 'Incident'];

// The most days of delay the hong-kong-service accepts at once
export const MAX_DELAY_DAYS = 365;

export interface PurchaseOrder {
	// Hong Kong's own order number
	id: number;
	// The order number GIFTS-4-U sent with the purchase order
	gfuOrderId: number;
	sku: string;
	// null when the webshop does not know the SKU or could not be reached
	product: string | null;
	quantity: number;
	statusId: number;
	status: string;
	// Where it is after Hong Kong: DHL's status or 'Received' by the warehouse, from the Control Tower.
	// null while it is still in Hong Kong, or when the Control Tower could not be reached
	shipping: string | null;
	// Extra days Hong Kong reported on top of the normal delivery time
	delayDays: number;
	// In CET, e.g. "2026-12-25T13:00:00+01:00"; null for orders from before it was calculated
	expectedArrival: string | null;
}

export interface HongKongData {
	orders: PurchaseOrder[];
	// Every status, in the order of the backend
	statuses: ApiStatus[];
	loadedAt: Date;
	// The hong-kong-service could not be reached: the page has no orders to show
	loadFailed: boolean;
	// Only the webshop could not be reached: the orders are shown without product names
	productsFailed: boolean;
}

// The last status GIFTS-4-U gives an order: it has arrived in its warehouse
export const RECEIVED = 'Received';

export function toPurchaseOrder(
	order: ApiOrder,
	products: ApiProduct[],
	statuses: ApiStatus[],
	purchaseOrders: ApiPurchaseOrder[]
): PurchaseOrder {
	const latest = purchaseOrders.find((purchaseOrder) => purchaseOrder.id === order.gfuOrderId)?.status ?? null;
	const isOurs = statuses.some((status) => status.label === latest);
	return {
		id: order.id,
		gfuOrderId: order.gfuOrderId,
		sku: order.sku,
		product: products.find((product) => product.sku === order.sku)?.title ?? null,
		quantity: order.quantity,
		statusId: order.statusId,
		status: order.status.label,
		shipping: isOurs ? null : latest,
		delayDays: order.delayDays,
		expectedArrival: order.expectedArrival
	};
}

// Different prefixes so the two numbers are never mixed up: HKN-1 is Hong Kong's, PO-100001 is GIFTS-4-U's
export function hongKongNumber(order: PurchaseOrder) {
	return `HKN-${order.id}`;
}

export function gfuNumber(order: PurchaseOrder) {
	return `PO-${order.gfuOrderId}`;
}

// 'All' gives every order, otherwise only the orders with that status
export function ordersWithStatus(orders: PurchaseOrder[], status: string) {
	return status === 'All' ? orders : orders.filter((order) => order.status === status);
}

// "09 Dec 2026 · 19:45 CET"
export function formatLoadedAt(date: Date) {
	const text = date.toLocaleString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Amsterdam'
	});
	return `${text.replace(', ', ' · ')} CET`;
}

// "2026-12-25T13:00:00+01:00" → "25 Dec 2026 · 13:00 CET"; "—" when there is no date yet
export function formatExpectedArrival(expectedArrival: string | null) {
	if (expectedArrival === null) {
		return '—';
	}
	return formatLoadedAt(new Date(expectedArrival));
}

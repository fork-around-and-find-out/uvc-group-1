// Purchase orders to Hong Kong, read from the control-tower-service through the API gateway (US-017).
// Hong Kong reports every status change and its expected arrival to the Control Tower, which keeps the latest. DHL does
// the same while it brings the purchase order to the warehouse.
import { invalidate } from '$app/navigation';
import { API_URL } from './api.ts';

export const PURCHASE_ORDERS_URL = `${API_URL}/control-tower/purchase-orders`;

// The last status: the warehouse confirmed the goods arrived, so the order is done
export const RECEIVED = 'Received';
// The statuses a purchase order has while Hong Kong works on it; after that it is ready for DHL or on its way
const AT_HONG_KONG = ['Confirmed', 'Preparing'];

// A problem Hong Kong reported on a purchase order (US-019), shown on it in the Control Tower (US-020)
export interface PurchaseOrderException {
	id: number;
	// Out of stock, Unable to fulfil or Incident
	type: string;
	description: string;
	// The days it adds to the expected arrival
	delayDays: number;
	// As Hong Kong sent it, in CET, e.g. "2026-12-10T13:20:00+01:00"
	reportedAt: string;
}

// One purchase order as GET /control-tower/purchase-orders returns it
export interface PurchaseOrder {
	// The GIFTS-4-U restock order number Hong Kong gets with the order
	id: number;
	sku: string;
	quantity: number;
	// The customer order that waits for it; null when it only refills the stock
	orderId: number | null;
	// false while Hong Kong hasn't received the order yet
	sent: boolean;
	// The latest status Hong Kong, DHL or the warehouse reported; null until Hong Kong has it
	status: string | null;
	// As Hong Kong calculated it, plus DHL's delays, in CET, e.g. "2026-12-25T13:00:00+01:00"; null until Hong Kong has it
	expectedArrival: string | null;
	// Oldest first
	exceptions: PurchaseOrderException[];
}

export type SortDirection = 'asc' | 'desc';

// What a page gets to show: the purchase orders, or why they could not be loaded
export interface PurchaseOrdersResult {
	purchaseOrders: PurchaseOrder[];
	error: string | null;
}

// Loads every purchase order. Never throws: when the Control Tower (or the gateway) cannot be
// reached, the page still opens and shows the error instead of the list.
export async function loadPurchaseOrders(fetch: typeof globalThis.fetch): Promise<PurchaseOrdersResult> {
	try {
		const response = await fetch(PURCHASE_ORDERS_URL);
		if (!response.ok) {
			return { purchaseOrders: [], error: `The Control Tower answered with status ${response.status}.` };
		}
		const body: { data: PurchaseOrder[] } = await response.json();
		return { purchaseOrders: body.data, error: null };
	} catch {
		return { purchaseOrders: [], error: 'The Control Tower could not be reached.' };
	}
}

// How often an open page gets the latest purchase orders
const REFRESH_MS = 5000;

// Loads the purchase orders of the open page again every 5 seconds, so a new one or a new status shows up by itself.
// For an $effect of the page: returns the function that stops it.
export function refreshPurchaseOrders() {
	// Runs the page's load function again, as it gets its data from this URL
	const timer = setInterval(() => invalidate(PURCHASE_ORDERS_URL), REFRESH_MS);
	return () => clearInterval(timer);
}

// 100002 → "PO-100002"
export const poNumber = (po: Pick<PurchaseOrder, 'id'>) => `PO-${po.id}`;

// What it is for: "#114" for a customer order that waits for it, "Stock" when it only refills the stock
export const purposeOf = (po: PurchaseOrder) => (po.orderId === null ? 'Stock' : `#${po.orderId}`);

// What to show as the status: Hong Kong's latest, or why there is none yet
export const statusOf = (po: PurchaseOrder) => po.status ?? (po.sent ? 'Sent' : 'Not sent');

// Late: the expected arrival has passed and the warehouse hasn't received the order yet
export const isLate = (po: PurchaseOrder, now: Date = new Date()) =>
	po.expectedArrival !== null && po.status !== RECEIVED && new Date(po.expectedArrival) < now;

// An exception stays open until Hong Kong has the order ready for pickup: then the problem is behind it,
// also when DHL brings it to the warehouse and once the warehouse has received the order
export const isOpen = (po: PurchaseOrder) => po.status === null || AT_HONG_KONG.includes(po.status);
export const openExceptions = (po: PurchaseOrder) => (isOpen(po) ? po.exceptions : []);
export const hasOpenException = (po: PurchaseOrder) => openExceptions(po).length > 0;

// A sorted copy; orders without an expected arrival go last, the rest keep the order the API gave them
export function sortByExpectedArrival(purchaseOrders: PurchaseOrder[], direction: SortDirection = 'asc') {
	const factor = direction === 'asc' ? 1 : -1;
	const time = (po: PurchaseOrder) => (po.expectedArrival ? new Date(po.expectedArrival).getTime() : null);
	return [...purchaseOrders].sort((a, b) => {
		const [ta, tb] = [time(a), time(b)];
		if (ta === null || tb === null) return Number(ta === null) - Number(tb === null);
		return factor * (ta - tb);
	});
}

// The purchase orders the warehouse hasn't received yet, the first to arrive first
export const onTheWay = (purchaseOrders: PurchaseOrder[]) =>
	sortByExpectedArrival(purchaseOrders.filter((po) => po.status !== RECEIVED));

// The steps of a purchase order, and at which one each status is. Every other status is one of DHL's.
export const STEPS = ['Confirmed', 'Ready for pickup', 'With DHL', 'Warehouse'];
const STEP_OF_STATUS: Record<string, number> = {
	Confirmed: 0,
	Preparing: 0,
	'Ready for pickup': 1,
	// DHL is booked but hasn't collected it yet (#269)
	'Pickup planned': 1,
	// It is there, and the warehouse still has to confirm it
	Delivered: 3
};
export const stepOf = ({ status }: PurchaseOrder) => (status === null ? 0 : (STEP_OF_STATUS[status] ?? 2));

// DHL's statuses for something that holds a shipment up
export const DHL_PROBLEMS = ['Staff shortage', 'Road accident', 'Stuck in customs'];

// What is wrong where the purchase order is now: the last problem Hong Kong reported, or DHL's status when it is held
// up, e.g. "Stuck in customs". null when nothing is wrong
export function problemOf(po: PurchaseOrder) {
	const exceptions = openExceptions(po);
	if (exceptions.length > 0) return exceptions[exceptions.length - 1].type;
	if (DHL_PROBLEMS.includes(statusOf(po))) return statusOf(po);
	return null;
}

// The one the Dashboard follows: one that a customer order waits for before one that refills the stock, then the
// furthest on its way, then the first to arrive
export const toFollow = (purchaseOrders: PurchaseOrder[]): PurchaseOrder | undefined => {
	const rank = (po: PurchaseOrder) => stepOf(po) + (po.orderId === null ? 0 : STEPS.length);
	return onTheWay(purchaseOrders).sort((a, b) => rank(b) - rank(a))[0];
};

// Late purchase orders, the longest overdue first
export const latePurchaseOrders = (purchaseOrders: PurchaseOrder[], now: Date = new Date()) =>
	sortByExpectedArrival(purchaseOrders.filter((po) => isLate(po, now)));

// Purchase orders to Hong Kong, read from the control-tower-service through the API gateway (US-017).
// Hong Kong reports every status change and its expected arrival to the Control Tower, which keeps the latest.
import { API_URL } from './api.ts';

export const PURCHASE_ORDERS_URL = `${API_URL}/control-tower/purchase-orders`;

// The last status: the warehouse confirmed the goods arrived, so the order is done
export const RECEIVED = 'Received';
// Hong Kong's last status: the goods are ready for DHL, so Hong Kong is done with the order
export const READY_FOR_PICKUP = 'Ready for pickup';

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
	// false while Hong Kong hasn't received the order yet
	sent: boolean;
	// The latest status Hong Kong reported; null until Hong Kong has it
	status: string | null;
	// As Hong Kong calculated it, in CET, e.g. "2026-12-25T13:00:00+01:00"; null until Hong Kong has it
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

// 100002 → "PO-100002"
export const poNumber = (po: PurchaseOrder) => `PO-${po.id}`;

// What to show as the status: Hong Kong's latest, or why there is none yet
export const statusOf = (po: PurchaseOrder) => po.status ?? (po.sent ? 'Sent' : 'Not sent');

// Late: the expected arrival has passed and the warehouse hasn't received the order yet
export const isLate = (po: PurchaseOrder, now: Date = new Date()) =>
	po.expectedArrival !== null && po.status !== RECEIVED && new Date(po.expectedArrival) < now;

// An exception stays open until Hong Kong has the order ready for pickup: then the problem is behind it,
// also once the warehouse has received the order
export const isOpen = (po: PurchaseOrder) => po.status !== READY_FOR_PICKUP && po.status !== RECEIVED;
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

// Late purchase orders, the longest overdue first
export const latePurchaseOrders = (purchaseOrders: PurchaseOrder[], now: Date = new Date()) =>
	sortByExpectedArrival(purchaseOrders.filter((po) => isLate(po, now)));

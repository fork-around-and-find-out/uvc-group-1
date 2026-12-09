// Purchase orders from the Hong Kong service, read through the API gateway (US-017)

// The gateway; set VITE_API_URL to reach it somewhere else than on this machine
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
export const PURCHASE_ORDERS_URL = `${API_URL}/hong-kong/orders`;

// One purchase order as GET /hong-kong/orders returns it
export interface PurchaseOrder {
	id: number;
	gfuOrderId: number;
	sku: string;
	quantity: number;
	// Midnight UTC of the expected day, e.g. "2026-12-24T00:00:00.000Z"
	expectedArrival: string;
	status: { id: number; label: string; received: boolean };
	// Worked out by the Hong Kong service: the expected arrival date has passed and it is not received
	late: boolean;
}

export type SortDirection = 'asc' | 'desc';

// What a page gets to show: the purchase orders, or why they could not be loaded
export interface PurchaseOrdersResult {
	purchaseOrders: PurchaseOrder[];
	error: string | null;
}

// Loads every purchase order. Never throws: when the Hong Kong service (or the gateway) cannot be
// reached, the page still opens and shows the error instead of the list.
export async function loadPurchaseOrders(fetch: typeof globalThis.fetch): Promise<PurchaseOrdersResult> {
	try {
		const response = await fetch(PURCHASE_ORDERS_URL);
		if (!response.ok) {
			return { purchaseOrders: [], error: `The Hong Kong service answered with status ${response.status}.` };
		}
		const body: { data: PurchaseOrder[] } = await response.json();
		return { purchaseOrders: body.data, error: null };
	} catch {
		return { purchaseOrders: [], error: 'The Hong Kong service could not be reached.' };
	}
}

// 100002 → "PO-100002"
export const poNumber = (po: PurchaseOrder) => `PO-${po.gfuOrderId}`;

// "2026-12-24T00:00:00.000Z" → "2026-12-24", the format formatDate expects
export const arrivalDay = (po: PurchaseOrder) => po.expectedArrival.slice(0, 10);

// A sorted copy; orders with the same date stay in the order the API gave them
export function sortByExpectedArrival(purchaseOrders: PurchaseOrder[], direction: SortDirection = 'asc') {
	const factor = direction === 'asc' ? 1 : -1;
	return [...purchaseOrders].sort((a, b) => factor * a.expectedArrival.localeCompare(b.expectedArrival));
}

// Late purchase orders, the longest overdue first
export const latePurchaseOrders = (purchaseOrders: PurchaseOrder[]) =>
	sortByExpectedArrival(purchaseOrders.filter((po) => po.late));

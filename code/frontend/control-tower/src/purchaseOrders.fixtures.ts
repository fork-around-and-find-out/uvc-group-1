// Purchase orders as GET /control-tower/purchase-orders returns them, for the tests.
// "Late" is worked out against the real clock, so the dates are far in the past or far in the future.
import type { PurchaseOrder, PurchaseOrderException, PurchaseOrdersResult } from '#lib/purchaseOrders.ts';

const po = (
	id: number,
	sku: string,
	quantity: number,
	status: string,
	expectedArrival: string,
	exceptions: PurchaseOrderException[] = [],
	orderId: number | null = null
): PurchaseOrder => ({ id, sku, quantity, orderId, sent: true, status, expectedArrival, exceptions });

// Exceptions Hong Kong reported (US-019)
export const fire: PurchaseOrderException = {
	id: 1,
	type: 'Incident',
	description: 'Fire in the factory',
	delayDays: 5,
	reportedAt: '2026-12-10T13:20:00+01:00'
};
export const shortage: PurchaseOrderException = {
	id: 2,
	type: 'Out of stock',
	description: 'Blank mugs ran out',
	delayDays: 1,
	reportedAt: '2026-12-08T09:05:00+01:00'
};

// In API order (by id), not by expected arrival
export const purchaseOrders: PurchaseOrder[] = [
	// Being prepared, expected later
	po(100001, '02-L-W-01', 200, 'Preparing', '2099-01-14T13:00:00+01:00'),
	// Late: the expected arrival has passed and Hong Kong isn't done with it; customer order 114 waits for it
	po(100002, '06-M-W-00', 150, 'Confirmed', '2020-01-06T13:00:00+01:00', [], 114),
	// Not late: the expected arrival has passed, but the warehouse has received it, so its exception is resolved
	po(100003, '03-M-B-01', 100, 'Received', '2020-01-03T13:00:00+01:00', [shortage]),
	// Being prepared, expected soon, with an open exception
	po(100004, '01-S-P-00', 240, 'Preparing', '2099-01-10T13:00:00+01:00', [fire])
];

export const loaded: PurchaseOrdersResult = { purchaseOrders, error: null };

// Purchase orders as GET /control-tower/purchase-orders returns them, for the tests.
// "Late" is worked out against the real clock, so the dates are far in the past or far in the future.
import type { PurchaseOrder, PurchaseOrdersResult } from '#lib/purchaseOrders.ts';

const po = (id: number, sku: string, quantity: number, status: string, expectedArrival: string): PurchaseOrder => ({
	id,
	sku,
	quantity,
	sent: true,
	status,
	expectedArrival
});

// In API order (by id), not by expected arrival
export const purchaseOrders: PurchaseOrder[] = [
	// Being prepared, expected later
	po(100001, '02-L-W-01', 200, 'Preparing', '2099-01-14T13:00:00+01:00'),
	// Late: the expected arrival has passed and Hong Kong isn't done with it
	po(100002, '06-M-W-00', 150, 'Confirmed', '2020-01-06T13:00:00+01:00'),
	// Not late: the expected arrival has passed, but Hong Kong has it ready for pickup
	po(100003, '03-M-B-01', 100, 'Ready for pickup', '2020-01-03T13:00:00+01:00'),
	// Being prepared, expected soon
	po(100004, '01-S-P-00', 240, 'Preparing', '2099-01-10T13:00:00+01:00')
];

export const loaded: PurchaseOrdersResult = { purchaseOrders, error: null };

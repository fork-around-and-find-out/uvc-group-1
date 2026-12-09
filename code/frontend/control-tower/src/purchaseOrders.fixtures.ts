// Purchase orders as GET /hong-kong/orders returns them, for the tests
import type { PurchaseOrder, PurchaseOrdersResult } from '#lib/purchaseOrders.ts';

const status = (id: number, label: string, received = false) => ({ id, label, received });

// In API order (by id), not by expected arrival
export const purchaseOrders: PurchaseOrder[] = [
	// On its way, expected later
	{ id: 1, gfuOrderId: 100001, sku: 'HK-ITEM-001', quantity: 200, expectedArrival: '2026-12-14T00:00:00.000Z', status: status(2, 'Shipped'), late: false },
	// Late: the expected arrival date has passed and it was not received
	{ id: 2, gfuOrderId: 100002, sku: 'HK-ITEM-002', quantity: 150, expectedArrival: '2026-12-06T00:00:00.000Z', status: status(1, 'Ordered'), late: true },
	// Not late: the expected arrival date has passed, but it was received
	{ id: 3, gfuOrderId: 100003, sku: 'HK-ITEM-003', quantity: 100, expectedArrival: '2026-12-03T00:00:00.000Z', status: status(5, 'Received at warehouse', true), late: false },
	// On its way, expected soon
	{ id: 4, gfuOrderId: 100004, sku: 'HK-ITEM-004', quantity: 240, expectedArrival: '2026-12-10T00:00:00.000Z', status: status(4, 'In customs (Netherlands)'), late: false }
];

export const loaded: PurchaseOrdersResult = { purchaseOrders, error: null };

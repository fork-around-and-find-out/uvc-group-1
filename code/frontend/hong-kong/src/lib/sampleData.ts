// Sample data for Hong Kong Novelty Goods Inc. Order numbers and statuses follow the hong-kong-service
// (code/backend/hong-kong-service). There is no backend connection yet: the page reads its data from this file.
// Stock is not tracked here: as Mike said, we only model what is connected to GIFTS-4-U.

export interface PurchaseOrder {
	// Hong Kong's own order number
	id: number;
	// The order number GIFTS-4-U sent with the purchase order
	gfuOrderId: number;
	sku: string;
	product: string;
	quantity: number;
	requested: string;
	expectedShipping: string;
	// Extra days when the order is delayed, e.g. because Hong Kong is out of stock
	delayDays: number;
	status: string;
}

export const AS_OF = '24 Nov 2026 · 09:41 CET';

export const statuses = ['Received', 'Processing', 'Out of stock', 'Shipped'];

export const orders: PurchaseOrder[] = [
	{ id: 58201, gfuOrderId: 100001, sku: '02 L W', product: 'Mug · Large · White', quantity: 200, requested: '2026-11-20', expectedShipping: '2026-11-30', delayDays: 0, status: 'Processing' },
	{ id: 58202, gfuOrderId: 100002, sku: '06 M W', product: 'Cushion · Medium · White', quantity: 240, requested: '2026-11-18', expectedShipping: '2026-11-22', delayDays: 0, status: 'Shipped' },
	{ id: 58203, gfuOrderId: 100003, sku: '03 M W', product: 'T-shirt · Medium · White', quantity: 300, requested: '2026-11-21', expectedShipping: '2026-12-01', delayDays: 0, status: 'Received' },
	{ id: 58204, gfuOrderId: 100004, sku: '03 M P', product: 'T-shirt · Medium · Pink', quantity: 150, requested: '2026-11-21', expectedShipping: '2026-12-05', delayDays: 5, status: 'Out of stock' },
	{ id: 58205, gfuOrderId: 100005, sku: '06 M B', product: 'Cushion · Medium · Blue', quantity: 100, requested: '2026-11-22', expectedShipping: '2026-12-02', delayDays: 0, status: 'Received' },
	{ id: 58206, gfuOrderId: 100006, sku: '02 L B', product: 'Mug · Large · Black', quantity: 120, requested: '2026-11-17', expectedShipping: '2026-11-21', delayDays: 0, status: 'Shipped' },
	{ id: 58207, gfuOrderId: 100007, sku: '01 S P', product: 'Teddy bear · Small · Pink', quantity: 80, requested: '2026-11-23', expectedShipping: '2026-12-08', delayDays: 7, status: 'Out of stock' }
];

// Different prefixes so the two numbers are never mixed up: HKN-58201 is Hong Kong's, PO-100001 is GIFTS-4-U's
export function hongKongNumber(order: PurchaseOrder) {
	return `HKN-${order.id}`;
}

export function gfuNumber(order: PurchaseOrder) {
	return `PO-${order.gfuOrderId}`;
}

// 'All' gives every order, otherwise only the orders with that status
export function ordersWithStatus(status: string) {
	return status === 'All' ? orders : orders.filter((order) => order.status === status);
}

// "2026-11-30" → "30 Nov 2026"
export function formatDate(isoDate: string) {
	return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

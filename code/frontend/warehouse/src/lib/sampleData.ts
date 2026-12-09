// Sample data for the warehouse. Order numbers and statuses follow the warehouse-service seed
// (code/backend/warehouse-service); the products are the same blanks as in the Control Tower.
// There is no backend connection yet: both pages read their data from this file.

export interface Order {
	id: number;
	sku: string;
	product: string;
	quantity: number;
	status: string;
	expectedDispatch: string;
}

export interface StockItem {
	sku: string;
	product: string;
	// How many are in the warehouse; orders from the webshop are subtracted when they are created
	quantity: number;
	// At or below this the SKU is reordered from Hong Kong (the reorder point)
	threshold: number;
}

export const AS_OF = '24 Nov 2026 · 09:41 CET';

// The order of the statuses an order goes through in the warehouse
export const statuses = ['Received', 'Processing', 'Shipped'];

export const orders: Order[] = [
	{ id: 100001, sku: '02 L W', product: 'Mug · Large · White', quantity: 48, status: 'Received', expectedDispatch: '2026-11-27' },
	{ id: 100002, sku: '03 M W', product: 'T-shirt · Medium · White', quantity: 120, status: 'Processing', expectedDispatch: '2026-11-26' },
	{ id: 100003, sku: '06 M W', product: 'Cushion · Medium · White', quantity: 80, status: 'Shipped', expectedDispatch: '2026-11-24' },
	{ id: 100004, sku: '02 L W', product: 'Mug · Large · White', quantity: 1, status: 'Processing', expectedDispatch: '2026-11-25' },
	{ id: 100005, sku: '03 L W', product: 'T-shirt · Large · White', quantity: 2, status: 'Received', expectedDispatch: '2026-11-28' },
	{ id: 100006, sku: '02 L B', product: 'Mug · Large · Black', quantity: 36, status: 'Shipped', expectedDispatch: '2026-11-23' },
	{ id: 100007, sku: '06 M B', product: 'Cushion · Medium · Blue', quantity: 24, status: 'Processing', expectedDispatch: '2026-11-26' },
	{ id: 100008, sku: '03 M P', product: 'T-shirt · Medium · Pink', quantity: 1, status: 'Received', expectedDispatch: '2026-12-02' }
];

export const stock: StockItem[] = [
	{ sku: '02 L W', product: 'Mug · Large · White', quantity: 38, threshold: 50 },
	{ sku: '03 M W', product: 'T-shirt · Medium · White', quantity: 84, threshold: 150 },
	{ sku: '03 L W', product: 'T-shirt · Large · White', quantity: 410, threshold: 150 },
	{ sku: '06 M W', product: 'Cushion · Medium · White', quantity: 1240, threshold: 300 },
	{ sku: '02 L B', product: 'Mug · Large · Black', quantity: 680, threshold: 300 },
	{ sku: '06 M B', product: 'Cushion · Medium · Blue', quantity: 48, threshold: 100 },
	{ sku: '03 M P', product: 'T-shirt · Medium · Pink', quantity: 0, threshold: 150 }
];

// 'All' gives every order, otherwise only the orders with that status
export function ordersWithStatus(status: string) {
	return status === 'All' ? orders : orders.filter((order) => order.status === status);
}

export function stockStatus(item: StockItem) {
	if (item.quantity === 0) return 'Out of stock';
	if (item.quantity < item.threshold) return 'Low stock';
	return 'OK';
}

export function belowReorderPoint() {
	return stock.filter((item) => stockStatus(item) !== 'OK');
}

// "2026-11-27" → "27 Nov 2026"
export function formatDate(isoDate: string) {
	return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

// What the warehouse pages show, made from the rows of the warehouse-service (src/lib/api.ts),
// and the filter functions.

// One row per order part, so an order with several products has several rows
export interface Order {
	// The GFU (webshop) order id
	id: number;
	// The webshop's order part id
	partId: number;
	sku: string;
	// From the webshop; null when the webshop doesn't know the SKU or can't be reached
	product: string | null;
	quantity: number;
	statusId: number;
	status: string;
	// Extra days the order's current status takes; 0 when it is on schedule
	delayDays: number;
	// false while this product waits for a purchase order from Hong Kong
	inStock: boolean;
	// One of the order's products isn't in stock, so it can't be picked yet
	waitsForStock: boolean;
}

// The statuses the warehouse-service accepts for an order that waits for stock
const STATUSES_WHILE_WAITING = ['Received', 'Delayed'];
export const canHaveStatus = (order: Order, status: string) =>
	!order.waitsForStock || STATUSES_WHILE_WAITING.includes(status);

export interface StockItem {
	sku: string;
	product: string | null;
	// How many are in the warehouse; orders from the webshop are subtracted when they are created
	quantity: number;
	// At or below this the SKU is reordered from Hong Kong (the reorder point); null when there is none
	threshold: number | null;
}

// 'All' gives every order, otherwise only the orders with that status
export function ordersWithStatus(orders: Order[], status: string) {
	return status === 'All' ? orders : orders.filter((order) => order.status === status);
}

export function stockStatus(item: StockItem) {
	if (item.quantity === 0) return 'Out of stock';
	if (item.threshold !== null && item.quantity < item.threshold) return 'Low stock';
	return 'OK';
}

export function belowReorderPoint(stock: StockItem[]) {
	return stock.filter((item) => stockStatus(item) !== 'OK');
}

// When the data was loaded: "09 Dec 2026 · 19:45 CET"
export function formatLoadedAt(date: Date) {
	const time = date.toLocaleString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Amsterdam'
	});
	return `${time.replace(', ', ' · ')} CET`;
}

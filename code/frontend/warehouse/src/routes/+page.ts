import { getOrders, getStatuses, productNamesOrNone } from '#lib/api.ts';
import type { Order } from '#lib/warehouse.ts';

export interface OrdersData {
	orders: Order[];
	// The statuses in the order an order goes through them, one filter chip each
	statuses: string[];
	loadedAt: Date;
	// The warehouse-service couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
	// The webshop couldn't be reached: the orders are shown without product names
	productsMissing: boolean;
}

// The orders and statuses come from the warehouse-service, the product names from the webshop-service,
// all through the API gateway and at the same time
export async function load({ fetch }): Promise<OrdersData> {
	const namesRequest = productNamesOrNone(fetch);
	try {
		const [rows, statuses, names] = await Promise.all([getOrders(fetch), getStatuses(fetch), namesRequest]);
		const orders = rows.flatMap((row) =>
			row.parts.map((part) => ({
				id: row.id,
				partId: part.id,
				sku: part.sku,
				product: names?.[part.sku] ?? null,
				quantity: part.quantity,
				status: row.status.label,
				delayDays: row.status.delay
			}))
		);
		return {
			orders,
			statuses: statuses.map((status) => status.label),
			loadedAt: new Date(),
			loadFailed: false,
			productsMissing: names === null
		};
	} catch (err) {
		console.error('Could not load the orders:', err);
		return { orders: [], statuses: [], loadedAt: new Date(), loadFailed: true, productsMissing: false };
	}
}

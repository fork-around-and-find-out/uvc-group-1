import { getOrderStatuses, getOrders } from '#lib/api.ts';

// Every order and every status from the webshop-service, newest order first.
// When the webshop-service can't be reached, orders is null and the page says so.
export async function load({ fetch }) {
	try {
		const [orders, statuses] = await Promise.all([getOrders(fetch), getOrderStatuses(fetch)]);
		return { orders: orders.reverse(), statuses };
	} catch (err) {
		console.error('Could not load the orders:', err);
		return { orders: null, statuses: [] };
	}
}

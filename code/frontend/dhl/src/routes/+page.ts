import { getOrders, getStatuses, type ApiDhlStatus } from '#lib/api.ts';
import { toDhlOrders, type DhlOrder } from '#lib/dhl.ts';

export interface OrdersData {
	// The orders DHL still has (not delivered or cancelled)
	orders: DhlOrder[];
	// Every status an order can be changed to
	statuses: ApiDhlStatus[];
	loadedAt: Date;
	// The dhl-service couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
}

// The orders and statuses come from the dhl-service, through the API gateway
export async function load({ fetch }): Promise<OrdersData> {
	try {
		const [orders, statuses] = await Promise.all([getOrders(fetch), getStatuses(fetch)]);
		return { orders: toDhlOrders(orders), statuses, loadedAt: new Date(), loadFailed: false };
	} catch (err) {
		console.error('Could not load the DHL orders:', err);
		return { orders: [], statuses: [], loadedAt: new Date(), loadFailed: true };
	}
}

import { getOrders } from '#lib/api.ts';
import { toDhlOrders, type DhlOrder } from '#lib/dhl.ts';

export interface OrdersData {
	// The orders DHL still has (not delivered or cancelled)
	orders: DhlOrder[];
	loadedAt: Date;
	// The dhl-service couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
}

// The orders come from the dhl-service, through the API gateway
export async function load({ fetch }): Promise<OrdersData> {
	try {
		return { orders: toDhlOrders(await getOrders(fetch)), loadedAt: new Date(), loadFailed: false };
	} catch (err) {
		console.error('Could not load the DHL orders:', err);
		return { orders: [], loadedAt: new Date(), loadFailed: true };
	}
}

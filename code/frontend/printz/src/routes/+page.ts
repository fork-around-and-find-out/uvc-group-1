import { getPrintzOrders, getPrintzStatuses, getWebshopOrderParts, type ApiPrintzStatus } from '#lib/api.ts';
import { toRows, type PrintzRow } from '#lib/printz.ts';

export interface OrdersData {
	rows: PrintzRow[];
	// The four production statuses, in order: the options to change a status
	statuses: ApiPrintzStatus[];
	loadedAt: Date;
	// The printz-service couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
	// The webshop couldn't be reached: the orders are shown without products and customisation
	productsMissing: boolean;
}

// The orders come from the printz-service; what each one prints comes from its webshop order,
// all through the API gateway. The webshop orders are fetched at the same time.
export async function load({ fetch }): Promise<OrdersData> {
	try {
		const [orders, statuses] = await Promise.all([getPrintzOrders(fetch), getPrintzStatuses(fetch)]);
		const gfuOrderIds = [...new Set(orders.map((order) => order.gfuOrderId))];
		let productsMissing = false;
		const parts = new Map(
			await Promise.all(
				gfuOrderIds.map(async (id) => {
					try {
						return [id, await getWebshopOrderParts(id, fetch)] as const;
					} catch (err) {
						console.error(`The webshop did not answer for order ${id}:`, err);
						productsMissing = true;
						return [id, null] as const;
					}
				})
			)
		);
		const rows = toRows(orders, (id) => parts.get(id) ?? null);
		return { rows, statuses, loadedAt: new Date(), loadFailed: false, productsMissing };
	} catch (err) {
		console.error('Could not load the PRINTZ orders:', err);
		return { rows: [], statuses: [], loadedAt: new Date(), loadFailed: true, productsMissing: false };
	}
}

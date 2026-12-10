import { getOrders, getProducts, getStatuses } from '#lib/api.ts';
import { toPurchaseOrder, type HongKongData } from '#lib/hongKong.ts';

// Product names are nice to have: without the webshop the orders are still shown, with only their SKU
const productsOrNothing = (fetchFn: typeof fetch) => getProducts(fetchFn).catch(() => null);

export async function load({ fetch }): Promise<HongKongData> {
	try {
		const [orders, statuses, products] = await Promise.all([
			getOrders(fetch),
			getStatuses(fetch),
			productsOrNothing(fetch)
		]);
		return {
			orders: orders.map((order) => toPurchaseOrder(order, products ?? [])),
			statuses: statuses.map((status) => status.label),
			loadedAt: new Date(),
			loadFailed: false,
			productsFailed: products === null
		};
	} catch {
		return { orders: [], statuses: [], loadedAt: new Date(), loadFailed: true, productsFailed: false };
	}
}

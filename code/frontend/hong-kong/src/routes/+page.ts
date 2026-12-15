import { getOrders, getProducts, getPurchaseOrders, getStatuses } from '#lib/api.ts';
import { toPurchaseOrder, type HongKongData } from '#lib/hongKong.ts';

// Product names are nice to have: without the webshop the orders are still shown, with only their SKU
const productsOrNothing = (fetchFn: typeof fetch) => getProducts(fetchFn).catch(() => null);

// So is where an order is after it left Hong Kong, which the Control Tower knows
const purchaseOrdersOrNothing = (fetchFn: typeof fetch) => getPurchaseOrders(fetchFn).catch(() => []);

export async function load({ fetch }): Promise<HongKongData> {
	try {
		const [orders, statuses, products, purchaseOrders] = await Promise.all([
			getOrders(fetch),
			getStatuses(fetch),
			productsOrNothing(fetch),
			purchaseOrdersOrNothing(fetch)
		]);
		return {
			orders: orders.map((order) => toPurchaseOrder(order, products ?? [], statuses, purchaseOrders)),
			statuses: statuses,
			loadedAt: new Date(),
			loadFailed: false,
			productsFailed: products === null
		};
	} catch {
		return { orders: [], statuses: [], loadedAt: new Date(), loadFailed: true, productsFailed: false };
	}
}

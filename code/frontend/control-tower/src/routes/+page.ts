import { loadPurchaseOrders } from '#lib/purchaseOrders.ts';
import { loadSalesTrends } from '#lib/salesTrends.ts';
import type { PageLoad } from './$types';

// Both through the API gateway, at the same time: the purchase orders from the control-tower-service, which
// Hong Kong reports to, and the sales summary from the webshop service
export const load: PageLoad = async ({ fetch }) => {
	const [purchaseOrders, salesTrends] = await Promise.all([loadPurchaseOrders(fetch), loadSalesTrends(fetch)]);
	return { ...purchaseOrders, salesTrends };
};

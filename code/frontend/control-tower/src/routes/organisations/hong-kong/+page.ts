import { loadPurchaseOrders } from '#lib/purchaseOrders.ts';
import type { PageLoad } from './$types';

// The purchase orders come from the Hong Kong service through the API gateway
export const load: PageLoad = ({ fetch }) => loadPurchaseOrders(fetch);

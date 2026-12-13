import { loadPurchaseOrders } from '#lib/purchaseOrders.ts';
import type { PageLoad } from './$types';

// The shipments are in #lib/controlTower.svelte.ts; the ones from Hong Kong are purchase orders of the control-tower-service
export const load: PageLoad = ({ fetch }) => loadPurchaseOrders(fetch);

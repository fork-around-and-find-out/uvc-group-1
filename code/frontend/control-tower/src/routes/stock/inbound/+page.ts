import { getParcelsFromHongKong, type Parcels } from '#lib/api.ts';
import { loadPurchaseOrders, type PurchaseOrdersResult } from '#lib/purchaseOrders.ts';

export interface InboundData extends PurchaseOrdersResult {
	// What DHL brings from Hong Kong, by purchase order number; null when DHL can't be reached
	parcels: Parcels | null;
}

// The purchase orders come from the control-tower-service and the size of their parcels from the dhl-service,
// both through the API gateway and at the same time
export async function load({ fetch }: { fetch: typeof globalThis.fetch }): Promise<InboundData> {
	const [purchaseOrders, parcels] = await Promise.all([
		loadPurchaseOrders(fetch),
		getParcelsFromHongKong(fetch).catch((err) => {
			console.error('Could not load the parcels from DHL:', err);
			return null;
		})
	]);
	return { ...purchaseOrders, parcels };
}

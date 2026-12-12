import { getPurchaseOrders, productNamesOrNone, type PurchaseOrder } from '#lib/api.ts';

export interface PurchaseOrdersData {
	purchaseOrders: (PurchaseOrder & { product: string | null })[];
	loadedAt: Date;
	// The Control Tower couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
	// The webshop couldn't be reached: the purchase orders are shown without product names
	productsMissing: boolean;
}

// The purchase orders come from the Control Tower, the product names from the webshop,
// both through the API gateway and at the same time
export async function load({ fetch }): Promise<PurchaseOrdersData> {
	const namesRequest = productNamesOrNone(fetch);
	try {
		const [rows, names] = await Promise.all([getPurchaseOrders(fetch), namesRequest]);
		// Newest first, so the ones on their way are at the top
		const purchaseOrders = rows
			.map((row) => ({ ...row, product: names?.[row.sku] ?? null }))
			.sort((a, b) => b.id - a.id);
		return { purchaseOrders, loadedAt: new Date(), loadFailed: false, productsMissing: names === null };
	} catch (err) {
		console.error('Could not load the purchase orders:', err);
		return { purchaseOrders: [], loadedAt: new Date(), loadFailed: true, productsMissing: false };
	}
}
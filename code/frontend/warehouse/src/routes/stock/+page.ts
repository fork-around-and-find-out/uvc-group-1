import { getStock, productNamesOrNone } from '#lib/api.ts';
import type { StockItem } from '#lib/warehouse.ts';

export interface StockData {
	stock: StockItem[];
	loadedAt: Date;
	// The warehouse-service couldn't be reached: the page opens empty and says so
	loadFailed: boolean;
	// The webshop couldn't be reached: the stock is shown without product names
	productsMissing: boolean;
}

// The stock comes from the warehouse-service, the product names from the webshop-service,
// both through the API gateway and at the same time
export async function load({ fetch }): Promise<StockData> {
	const namesRequest = productNamesOrNone(fetch);
	try {
		const [levels, names] = await Promise.all([getStock(fetch), namesRequest]);
		const stock = levels.map((level) => ({ ...level, product: names?.[level.sku] ?? null }));
		return { stock, loadedAt: new Date(), loadFailed: false, productsMissing: names === null };
	} catch (err) {
		console.error('Could not load the stock:', err);
		return { stock: [], loadedAt: new Date(), loadFailed: true, productsMissing: false };
	}
}

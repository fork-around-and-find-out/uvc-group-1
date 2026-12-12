import { getProductTitles, getStock, type ApiStockItem } from '#lib/api.ts';

export interface StockPageData {
	stock: ApiStockItem[];
	// Product names by SKU, from the webshop; empty when the webshop can't be reached (the SKU is shown instead)
	titles: Record<string, string>;
	loadFailed: boolean;
}

// The stock levels and re-order thresholds come from the warehouse, through the control-tower-service.
// When it can't be reached the page still opens and says so.
export async function load({ fetch }: { fetch: typeof globalThis.fetch }): Promise<StockPageData> {
	const [stock, titles] = await Promise.allSettled([getStock(fetch), getProductTitles(fetch)]);
	if (stock.status === 'rejected') console.error('Could not load the stock:', stock.reason);
	return {
		stock: stock.status === 'fulfilled' ? stock.value : [],
		titles: titles.status === 'fulfilled' ? titles.value : {},
		loadFailed: stock.status === 'rejected'
	};
}

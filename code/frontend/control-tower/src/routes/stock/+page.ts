import { getProductTitles, getStock, getStockTasks, type ApiStockItem, type ApiStockTask } from '#lib/api.ts';
import { loadPurchaseOrders, type PurchaseOrder } from '#lib/purchaseOrders.ts';

export interface StockPageData {
	stock: ApiStockItem[];
	// Product names by SKU, from the webshop; empty when the webshop can't be reached (the SKU is shown instead)
	titles: Record<string, string>;
	// Empty when the Control Tower can't be reached
	purchaseOrders: PurchaseOrder[];
	// The products that went to or below their re-order threshol; empty when the Control Tower can't be reached
	stockTasks: ApiStockTask[];
	loadFailed: boolean;
}

// The stock levels and re-order thresholds come from the warehouse, through the control-tower-service.
// When it can't be reached the page still opens and says so.
export async function load({ fetch }: { fetch: typeof globalThis.fetch }): Promise<StockPageData> {
	const purchaseOrdersRequest = loadPurchaseOrders(fetch);
	const [stock, titles, stockTasks] = await Promise.allSettled([getStock(fetch), getProductTitles(fetch), getStockTasks(fetch)]);
	const { purchaseOrders } = await purchaseOrdersRequest;
	if (stock.status === 'rejected') console.error('Could not load the stock:', stock.reason);
	return {
		stock: stock.status === 'fulfilled' ? stock.value : [],
		titles: titles.status === 'fulfilled' ? titles.value : {},
		purchaseOrders,
		stockTasks: stockTasks.status === 'fulfilled' ? stockTasks.value : [],
		loadFailed: stock.status === 'rejected'
	};
}

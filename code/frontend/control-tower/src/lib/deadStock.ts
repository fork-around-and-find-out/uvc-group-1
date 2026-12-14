// US-032: the dead stock, products in the warehouse that haven't sold within a set period, so the CEO can stop
// re-ordering them. The stock comes from the warehouse, the last sale from the webshop's sales trends.
import type { ApiStockItem } from './api.ts';
import type { SalesTrends } from './salesTrends.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

// The period the list starts with, as in the user story
export const DEFAULT_DEAD_STOCK_DAYS = 90;
// The webshop gives the last sale of the last 12 months, so the period can't be longer than that
export const MAX_DEAD_STOCK_DAYS = 365;

export interface DeadStockItem {
	sku: string;
	// null when the webshop doesn't have the product
	title: string | null;
	quantity: number;
	// null when it didn't sell in the last 12 months
	lastSoldAt: string | null;
}

// The products in stock whose last sale is longer ago than the period, or that didn't sell at all, the most stock first.
// The period is counted back from when the sales trends were calculated.
export function deadStock(stock: ApiStockItem[], trends: SalesTrends, days: number): DeadStockItem[] {
	const periodStart = new Date(trends.to).getTime() - days * DAY_MS;
	const sales = new Map(trends.products.map((product) => [product.sku, product]));

	return stock
		.filter((item) => item.quantity > 0)
		.map((item) => ({
			sku: item.sku,
			title: sales.get(item.sku)?.title ?? null,
			quantity: item.quantity,
			lastSoldAt: sales.get(item.sku)?.lastSoldAt ?? null
		}))
		.filter((item) => item.lastSoldAt === null || new Date(item.lastSoldAt).getTime() < periodStart)
		.sort((a, b) => b.quantity - a.quantity || a.sku.localeCompare(b.sku));
}

// What is typed as the period: a whole number of days from 1 to 365, or null
export function parseDays(value: number | null | undefined) {
	if (typeof value !== 'number' || !Number.isInteger(value)) return null;
	return value >= 1 && value <= MAX_DEAD_STOCK_DAYS ? value : null;
}

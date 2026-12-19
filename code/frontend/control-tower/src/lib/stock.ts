import type { ApiStockItem, ApiStockTask } from './api.ts';

// The status of a product's stock against its re-order threshold. With the default threshold of 0
// a product is only flagged once it has run out.
export function stockLevelStatus({ quantity, threshold }: { quantity: number; threshold: number }) {
	if (quantity === 0) return 'Out of stock';
	if (quantity < threshold) return 'Low stock';
	return 'OK';
}

// How much of its re-order threshold a product still has: 0 when it ran out, 0.5 when it is halfway
export const stockShare = ({ quantity, threshold }: { quantity: number; threshold: number }) =>
	quantity === 0 ? 0 : quantity / threshold;

// The products that are out of stock or below their threshold, the emptiest first
export const lowStock = (stock: ApiStockItem[]) =>
	stock.filter((item) => stockLevelStatus(item) !== 'OK').sort((a, b) => stockShare(a) - stockShare(b));

// A threshold as typed in: a whole number of 0 or more, or null when it isn't one.
// A number field gives a number, or null when it is empty or not a number.
export function parseThreshold(value: number | string | null | undefined): number | null {
	if (value === null || value === undefined) return null;
	const threshold = typeof value === 'number' ? value : /^\s*\d+\s*$/.test(value) ? Number(value) : NaN;
	return Number.isSafeInteger(threshold) && threshold >= 0 ? threshold : null;
}

// The text of a stock task: the new quantity, the threshold and the purchase order that refills it
export const stockTaskText = ({ quantity, threshold, purchaseOrderId }: ApiStockTask) =>
	`Stock went to ${quantity}, at or below its re-order threshold of ${threshold}. ` +
	(purchaseOrderId === null ? 'No purchase order refills it yet.' : `PO-${purchaseOrderId} refills it.`);
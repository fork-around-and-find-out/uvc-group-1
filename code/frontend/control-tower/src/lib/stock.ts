// The status of a product's stock against its re-order threshold. With the default threshold of 0
// a product is only flagged once it has run out.
export function stockLevelStatus({ quantity, threshold }: { quantity: number; threshold: number }) {
	if (quantity === 0) return 'Out of stock';
	if (quantity < threshold) return 'Low stock';
	return 'OK';
}

// A threshold as typed in: a whole number of 0 or more, or null when it isn't one.
// A number field gives a number, or null when it is empty or not a number.
export function parseThreshold(value: number | string | null | undefined): number | null {
	if (value === null || value === undefined) return null;
	const threshold = typeof value === 'number' ? value : /^\s*\d+\s*$/.test(value) ? Number(value) : NaN;
	return Number.isSafeInteger(threshold) && threshold >= 0 ? threshold : null;
}

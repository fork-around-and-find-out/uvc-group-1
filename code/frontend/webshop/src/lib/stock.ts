// Whether the warehouse has too few of a product for the quantity the customer is about to order.
// It can still be ordered (US-075): we restock it first, so the order takes a little longer to arrive.
export type Shortage = 'out of stock' | 'too few';

// null when the warehouse has enough, or when its stock is unknown (it didn't answer).
// `ordered` is null or undefined while the quantity field is empty.
export function shortageOf(inStock: number | null, ordered: number | null | undefined): Shortage | null {
	if (inStock === null) return null;
	if (inStock <= 0) return 'out of stock';
	return typeof ordered === 'number' && ordered > inStock ? 'too few' : null;
}

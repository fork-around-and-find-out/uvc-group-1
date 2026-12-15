// Whether the warehouse has too few of a product for what the customer orders, so it has to be restocked first.
// It can still be ordered (US-075); restocking only makes the order take longer. The product page (RestockNote)
// and the checkout's delivery estimate (delivery.ts) both go by this, so they always agree.
export type Shortage = 'out of stock' | 'too few';

// null when the warehouse has enough, or when its stock is unknown (it didn't answer).
// `ordered` is the quantity being ordered (null or undefined while the quantity field is empty); `inCart` how many
// of the product are already in the cart, as items of the same product share the warehouse's stock.
export function shortageOf(inStock: number | null, ordered: number | null | undefined, inCart = 0): Shortage | null {
	if (inStock === null) return null;
	if (inStock <= 0) return 'out of stock';
	const total = inCart + (typeof ordered === 'number' && Number.isFinite(ordered) ? ordered : 0);
	return total > inStock ? 'too few' : null;
}

// The shopping cart, shared by every page. It lives in memory only, so a page reload empties it.
import type { Product } from './sampleData.ts';

export interface CartItem {
	product: Product;
	quantity: number;
	// The text printed on a personalised product; empty for ready-made products
	text: string;
	textColour: string;
}

export const cart: CartItem[] = $state([]);

export function addToCart(item: CartItem) {
	cart.push(item);
}

export function removeFromCart(index: number) {
	cart.splice(index, 1);
}

export function emptyCart() {
	cart.length = 0;
}

export function cartTotalCents() {
	return cart.reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
}

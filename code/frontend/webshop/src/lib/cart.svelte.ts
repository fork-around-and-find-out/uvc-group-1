// The shopping cart, shared by every page. It lives in memory only, so a page reload empties it.
import type { PlaceOrderPart } from './api.ts';
import { MAX_QUANTITY, type Product } from './sampleData.ts';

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

// Changes how many of an item are ordered. Anything but a whole number from 1 to MAX_QUANTITY
// (e.g. a quantity field that is being cleared to type a new number) is ignored, so the cart always stays valid.
export function changeQuantity(index: number, quantity: number) {
	if (Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY) cart[index].quantity = quantity;
}

// How many of one product the whole cart orders: items of the same product (e.g. two mugs with
// different texts) come out of the same warehouse stock
export function cartQuantityOf(sku: string) {
	return cart.reduce((sum, item) => (item.product.sku === sku ? sum + item.quantity : sum), 0);
}

export function cartTotalCents() {
	return cart.reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
}

// The size is part of the SKU (product number, size, colour initial, variant: 02-L-W-00 is a Large mug),
// so the customer picks it by opening that product rather than choosing it separately
export const sizeOf = (sku: string) => sku.split('-')[1];

// The cart as the webshop-service takes it when the order is placed
export function cartAsOrderParts(): PlaceOrderPart[] {
	return cart.map(({ product, quantity, text, textColour }) => ({
		sku: product.sku,
		quantity,
		...(product.customizable && { customization: { color: textColour.toLowerCase(), size: sizeOf(product.sku), text } })
	}));
}

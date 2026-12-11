// The shopping cart, shared by every page. It is kept in the browser's localStorage, like the login, so a page
// reload or a typed address keeps it. Placing the order empties it.
import type { PlaceOrderPart } from './api.ts';
import { MAX_QUANTITY, type Product } from './sampleData.ts';

export interface CartItem {
	product: Product;
	quantity: number;
	// The text printed on a personalised product; empty for ready-made products
	text: string;
	textColour: string;
}

const STORAGE_KEY = 'gifts-4-u-cart';

const isQuantity = (quantity: unknown): quantity is number =>
	Number.isInteger(quantity) && (quantity as number) >= 1 && (quantity as number) <= MAX_QUANTITY;

// An item saved by an earlier version of the page, or changed by hand, is left out rather than breaking the cart
const isCartItem = (item: unknown): item is CartItem => {
	const { product, quantity, text, textColour } = (item ?? {}) as Partial<CartItem>;
	return typeof product?.sku === 'string' && typeof product.priceCents === 'number' && isQuantity(quantity)
		&& typeof text === 'string' && typeof textColour === 'string';
};

// localStorage is missing outside a browser (e.g. in the tests) and can refuse access (e.g. private browsing)
function stored(): CartItem[] {
	try {
		const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? '[]');
		return Array.isArray(saved) ? saved.filter(isCartItem) : [];
	} catch {
		return [];
	}
}

function store() {
	try {
		if (cart.length > 0) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(cart));
		else globalThis.localStorage?.removeItem(STORAGE_KEY);
	} catch {
		// Not kept after a reload, but in the cart until then
	}
}

export const cart: CartItem[] = $state(stored());

export function addToCart(item: CartItem) {
	cart.push(item);
	store();
}

export function removeFromCart(index: number) {
	cart.splice(index, 1);
	store();
}

export function emptyCart() {
	cart.length = 0;
	store();
}

// Changes how many of an item are ordered. Anything but a whole number from 1 to MAX_QUANTITY
// (e.g. a quantity field that is being cleared to type a new number) is ignored, so the cart always stays valid.
export function changeQuantity(index: number, quantity: number) {
	if (isQuantity(quantity)) {
		cart[index].quantity = quantity;
		store();
	}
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

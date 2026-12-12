// Fixed data for the webshop: the product type, prices and payment methods, the return reasons.
// The products and orders themselves come from the backend (src/lib/api.ts).

export interface Product {
	sku: string;
	title: string;
	summary: string;
	priceCents: number;
	// true: a blank you personalise yourself; false: a ready-made design
	customizable: boolean;
}

export const DELIVERY_CENTS = 495;
export const CARE_EMAIL = 'hello@gifts-4-u.com';

// Businesses (B2B) can order large quantities, e.g. a mug for every employee
export const MAX_QUANTITY = 100000;

// The payment methods the webshop-service accepts (value) and how they are shown (label)
export const paymentMethods = [
	{ value: 'bank-transfer', label: 'Bank transfer' },
	{ value: 'credit-card', label: 'Credit card' },
	{ value: 'wero', label: 'Wero' }
];

export const returnReasons = ['Order did not arrive', 'Damaged', 'Wrong quantity', 'Wrong product / wrong photo', 'Other'];

// 1800 → "€18.00"
export function formatPrice(cents: number) {
	return `€${(cents / 100).toFixed(2)}`;
}

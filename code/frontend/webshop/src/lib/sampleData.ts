// Sample data for the webshop: the orders come from the high-fidelity prototype (products/prototype).
// The shop and product pages get their products from the backend (src/lib/api.ts); the order pages still read this file.

export interface Product {
	sku: string;
	title: string;
	summary: string;
	priceCents: number;
	// true: a blank you personalise yourself; false: a ready-made design
	customizable: boolean;
}

export interface OrderStep {
	label: string;
	date: string;
	done: boolean;
}

export interface Order {
	id: string;
	placed: string;
	status: string;
	product: string;
	details: string;
	personalisation: string;
	quantity: number;
	priceCents: number;
	deliveryCents: number;
	steps: OrderStep[];
	shipment: { carrier: string; box: string; tracking: string; status: string };
	// Shown in a yellow box when the order is late
	delay?: string;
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

export const orders: Order[] = [
	{
		id: 'ORD-1842',
		placed: '24 Nov 2026 · 10:24 CET',
		status: 'Delayed',
		product: 'Personalised ceramic mug',
		details: 'White · 330 ml · 02 L W',
		personalisation: 'Emma’s morning magic',
		quantity: 1,
		priceCents: 1800,
		deliveryCents: DELIVERY_CENTS,
		steps: [
			{ label: 'Ordered', date: '24 Nov · 10:24 CET', done: true },
			{ label: 'In production', date: '25 Nov · 08:15 CET', done: true },
			{ label: 'Shipped', date: '27 Nov · 16:40 CET', done: true },
			{ label: 'Delivered', date: 'Expected 30 Nov 2026', done: false }
		],
		shipment: { carrier: 'DHL Netherlands', box: 'S', tracking: 'DHL-728401842', status: 'Delayed' },
		delay: 'Your parcel is delayed in transit. It is now expected on 30 Nov 2026, instead of 28 Nov.'
	},
	{
		id: 'ORD-5530',
		placed: '18 Nov 2026 · 14:02 CET',
		status: 'Delivered',
		product: 'Mug, large, white',
		details: 'White · 330 ml · 02 L W',
		personalisation: 'Our first holiday',
		quantity: 1,
		priceCents: 1800,
		deliveryCents: DELIVERY_CENTS,
		steps: [
			{ label: 'Ordered', date: '18 Nov · 14:02 CET', done: true },
			{ label: 'In production', date: '19 Nov · 09:30 CET', done: true },
			{ label: 'Shipped', date: '20 Nov · 15:10 CET', done: true },
			{ label: 'Delivered', date: '22 Nov · 11:45 CET', done: true }
		],
		shipment: { carrier: 'DHL Netherlands', box: 'S', tracking: 'DHL-728405530', status: 'Delivered' }
	}
];

export const returnReasons = ['Order did not arrive', 'Damaged', 'Wrong quantity', 'Wrong product / wrong photo', 'Other'];

// 1800 → "€18.00"
export function formatPrice(cents: number) {
	return `€${(cents / 100).toFixed(2)}`;
}

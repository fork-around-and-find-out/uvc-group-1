// Sample data for the webshop. The products match the webshop-service seed (code/backend/webshop-service),
// the orders come from the high-fidelity prototype (products/prototype).
// There is no backend connection yet: every page reads its data from this file.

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
export const MAX_QUANTITY = 10000;

// The payment methods the webshop-service accepts (value) and how they are shown (label)
export const paymentMethods = [
	{ value: 'bank-transfer', label: 'Bank transfer' },
	{ value: 'credit-card', label: 'Credit card' },
	{ value: 'wero', label: 'Wero' }
];

export const products: Product[] = [
	{ sku: '01-S-P-00', title: 'Teddy bear · Small · Pink', summary: 'A soft teddy bear in a shirt printed with your own text and colours.', priceCents: 1500, customizable: true },
	{ sku: '02-L-W-00', title: 'Mug · Large · White', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, customizable: true },
	{ sku: '02-L-B-00', title: 'Mug · Large · Black', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, customizable: true },
	{ sku: '03-M-W-00', title: 'Shirt · Medium · White', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, customizable: true },
	{ sku: '03-L-W-00', title: 'Shirt · Large · White', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, customizable: true },
	{ sku: '03-M-B-00', title: 'Shirt · Medium · Black', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, customizable: true },
	{ sku: '03-M-P-00', title: 'Shirt · Medium · Pink', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, customizable: true },
	{ sku: '06-M-W-00', title: 'Cushion · Medium · White', summary: 'A soft cushion printed with your own text, colours and image.', priceCents: 2500, customizable: true },
	{ sku: '06-M-B-00', title: 'Cushion · Medium · Blue', summary: 'A soft cushion printed with your own text, colours and image.', priceCents: 2500, customizable: true },
	{ sku: '01-S-P-01', title: '"Best Friends Forever" teddy bear', summary: 'A pink teddy bear in a ready-made "Best Friends Forever" shirt.', priceCents: 1700, customizable: false },
	{ sku: '02-L-W-01', title: '"Best Boss" mug', summary: 'A white 330 ml mug with a ready-made "Best Boss" print.', priceCents: 1600, customizable: false },
	{ sku: '03-M-B-01', title: '"Give Me Chocolate" shirt', summary: 'A black shirt with a ready-made "Give Me Chocolate" print.', priceCents: 2000, customizable: false }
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

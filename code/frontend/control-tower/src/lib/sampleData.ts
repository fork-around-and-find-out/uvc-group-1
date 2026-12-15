// Sample data from the high-fidelity prototype (products/prototype), for what is not connected to a backend yet:
// the inbound shipments, the product names that go with them, the organisation details and the supply chain overview.
// The orders, tasks and status changes come from the control-tower-service, the DHL shipments from the dhl-service,
// the production orders from the printz-service and the stock from the warehouse (src/lib/controlTower.svelte.ts).

import type { IconName } from './components/Icon.svelte';

export type PartnerId = 'hong-kong' | 'printz' | 'dhl';

export interface Customer {
	name: string;
	type: 'B2B' | 'B2C';
	email: string;
	phone: string;
}

export interface Contact {
	name: string;
	phone: string;
	email: string;
}

export interface Partner {
	id: PartnerId;
	name: string;
	portal: string;
	description: string;
	contacts: Contact[];
}

// A DHL parcel: dimensions in millimetres and weight in grams, as in the dhl-service
export interface Parcel {
	heightMm: number;
	widthMm: number;
	depthMm: number;
	weightGrams: number;
}

export interface StockItem {
	sku: string;
	product: string;
	available: number;
	reserved: number;
	reorderAt: number;
}

export const partners: Record<PartnerId, Partner> = {
	'hong-kong': {
		id: 'hong-kong',
		name: 'Hong Kong Novelty Goods Inc.',
		portal: 'Supplier portal',
		description: 'Blank products, inbound stock and customs clearance.',
		contacts: [{ name: 'Hong Kong operations', phone: '+852 2000 0100', email: 'orders@hkng.example' }]
	},
	printz: {
		id: 'printz',
		name: 'PRINTZ',
		portal: 'Production portal',
		description: 'Personalisation production, capacity and dispatch readiness.',
		contacts: [{ name: 'PRINTZ operations', phone: '+31 20 000 0300', email: 'production@printz.example' }]
	},
	// International and Dutch DHL are separate contacts (demo feedback)
	dhl: {
		id: 'dhl',
		name: 'DHL',
		portal: 'Shipment portal',
		description: 'Overseas shipments from Hong Kong, and shipments within the Netherlands.',
		contacts: [
			{ name: 'DHL International', phone: '+852 3000 0100', email: 'international@dhl.example' },
			{ name: 'DHL Netherlands', phone: '+31 20 000 0200', email: 'netherlands@dhl.example' }
		]
	}
};

// Only for the product names of the inbound shipments: the real stock comes from the warehouse (src/lib/api.ts)
export const stock: StockItem[] = [
	{ sku: '02 L W', product: 'Mug · Large · White', available: 38, reserved: 200, reorderAt: 50 },
	{ sku: '03 M W', product: 'T-shirt · Medium · White', available: 84, reserved: 120, reorderAt: 150 },
	{ sku: '03 L W', product: 'T-shirt · Large · White', available: 410, reserved: 48, reorderAt: 150 },
	{ sku: '06 M W', product: 'Cushion · Medium · White', available: 1240, reserved: 24, reorderAt: 300 },
	{ sku: '02 L B', product: 'Mug · Large · Black', available: 680, reserved: 36, reorderAt: 300 },
	{ sku: '06 M B', product: 'Cushion · Medium · Blue', available: 48, reserved: 80, reorderAt: 100 },
	{ sku: '03 M P', product: 'T-shirt · Medium · Pink', available: 0, reserved: 0, reorderAt: 150 }
];

// Purchase orders on their way from Hong Kong, shipped by DHL International (earliest arrival first)
export const inbound = [
	{ poId: 'PO-101', supplierRef: 'HKN-58209', sku: '02 L W', quantity: 200, status: 'Shipped', expectedArrival: '2026-11-30', delayDays: 0, parcel: { heightMm: 600, widthMm: 400, depthMm: 400, weightGrams: 24000 } },
	{ poId: 'PO-100', supplierRef: 'HKN-58208', sku: '06 M W', quantity: 240, status: 'Shipped', expectedArrival: '2026-12-02', delayDays: 0, parcel: { heightMm: 800, widthMm: 600, depthMm: 600, weightGrams: 21000 } },
	{ poId: 'PO-103', supplierRef: 'HKN-58211', sku: '06 M B', quantity: 100, status: 'Processing', expectedArrival: '2026-12-04', delayDays: 0, parcel: { heightMm: 600, widthMm: 600, depthMm: 400, weightGrams: 9000 } },
	{ poId: 'PO-102', supplierRef: 'HKN-58210', sku: '03 M P', quantity: 150, status: 'Out of stock', expectedArrival: '2026-12-07', delayDays: 5, parcel: { heightMm: 500, widthMm: 400, depthMm: 400, weightGrams: 15000 } }
];

// The supply chain overview on the Dashboard: how many orders are at each step. Sample numbers from the prototype
// for now. tone is the colour of the box: ok (green), warning (orange) or danger (red); status says the same in words.
export type Tone = 'ok' | 'warning' | 'danger';

export interface Location {
	name: string;
	subtitle: string;
	orders: number;
	status: string;
	tone: Tone;
	icon: IconName;
	// The Control Tower page it opens
	href: string;
}

// A DHL route between two locations, with the orders on the road
export interface Route {
	name: string;
	onTheRoad: number;
	inCustoms?: number;
	href: string;
}

// Something that goes wrong somewhere in the supply chain
export interface Problem {
	where: string;
	what: string;
	tone: Tone;
}

export interface SupplyChain {
	customers: Location;
	webshop: Location;
	warehouse: Location;
	printz: Location;
	delivered: Location;
	noveltyGoods: Location;
	toPrintz: Route;
	toCustomers: Route;
	fromHongKong: Route;
	problems: Problem[];
}

// The DHL page, showing only the shipments on this route
const dhlRoute = (route: string) => `/organisations/dhl?route=${encodeURIComponent(route)}`;

export const supplyChain: SupplyChain = {
	customers: { name: 'Customers', subtitle: 'B2C and B2B', orders: 182, status: 'OK', tone: 'ok', icon: 'home', href: '/orders' },
	webshop: { name: 'Webshop', subtitle: 'gifts4u.nl', orders: 40, status: 'OK', tone: 'ok', icon: 'cart', href: '/orders?status=Created' },
	warehouse: { name: 'Warehouse', subtitle: 'Gifts4U, Middelburg', orders: 22, status: 'Low stock', tone: 'warning', icon: 'warehouse', href: '/stock' },
	printz: { name: 'PRINTZ', subtitle: 'Print shop, Middelburg', orders: 68, status: 'Problem', tone: 'danger', icon: 'printer', href: '/organisations/printz' },
	delivered: { name: 'Delivered', subtitle: 'To customers', orders: 214, status: 'OK', tone: 'ok', icon: 'packageCheck', href: '/orders?status=Delivered' },
	noveltyGoods: { name: 'Novelty Goods', subtitle: 'Supplier, Hong Kong', orders: 1, status: 'Problem', tone: 'danger', icon: 'organisations', href: '/organisations/hong-kong' },
	toPrintz: { name: 'DHL NL', onTheRoad: 8, href: dhlRoute('Warehouse → PRINTZ') },
	toCustomers: { name: 'DHL NL', onTheRoad: 36, href: dhlRoute('PRINTZ → Customer') },
	fromHongKong: { name: 'DHL Int.', onTheRoad: 2, inCustoms: 1, href: dhlRoute('Hong Kong → Warehouse') },
	problems: [
		{ where: 'PRINTZ', what: 'printer fault', tone: 'danger' },
		{ where: 'Novelty Goods', what: '03 M P out of stock', tone: 'danger' },
		{ where: 'DHL Int.', what: 'customs hold', tone: 'danger' },
		{ where: 'Warehouse', what: '02 L W low', tone: 'warning' }
	]
};

// 600, 400, 400 mm and 24000 g → "60 × 40 × 40 cm · 24 kg"
export function formatParcel(parcel: Parcel) {
	const cm = (mm: number) => mm / 10;
	return `${cm(parcel.heightMm)} × ${cm(parcel.widthMm)} × ${cm(parcel.depthMm)} cm · ${parcel.weightGrams / 1000} kg`;
}

// "2026-12-01" → "01 Dec 2026"
export function formatDate(isoDate: string) {
	return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

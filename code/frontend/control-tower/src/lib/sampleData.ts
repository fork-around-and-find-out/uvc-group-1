// Sample data from the high-fidelity prototype (products/prototype), for what is not connected to a backend yet:
// the stock, the inbound shipments, production orders and DHL shipments, the stock alert and the organisation details.
// The orders, tasks and status changes come from the control-tower-service (src/lib/controlTower.svelte.ts).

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

export const productionOrders = [
	{ id: 'PRZ-001850', orderId: 'ORD-1850', product: 'Personalised mugs', quantity: 48, dueDate: '2026-12-01', status: 'Scheduled' },
	{ id: 'PRZ-001847', orderId: 'ORD-1847', product: 'Printed T-shirts', quantity: 120, dueDate: '2026-12-02', status: 'Printer fault' },
	{ id: 'PRZ-001831', orderId: 'ORD-1831', product: 'Photo cushions', quantity: 80, dueDate: '2026-12-02', status: 'Awaiting stock' },
	{ id: 'PRZ-001849', orderId: 'ORD-1849', product: 'Personalised mug', quantity: 1, dueDate: '2026-12-01', status: 'Scheduled' },
	{ id: 'PRZ-001844', orderId: 'ORD-1844', product: 'Photo cushions', quantity: 24, dueDate: '2026-11-30', status: 'In production' },
	{ id: 'PRZ-001841', orderId: 'ORD-1841', product: 'Personalised mugs', quantity: 36, dueDate: '2026-11-30', status: 'Ready' }
];

export const shipments = [
	{ id: 'DHL-INT-880', orderId: 'PO-101', network: 'International', service: 'Freight', parcel: { heightMm: 600, widthMm: 400, depthMm: 400, weightGrams: 24000 }, delivery: '2026-11-30', status: 'In transit' },
	{ id: 'DHL-INT-879', orderId: 'PO-100', network: 'International', service: 'Freight', parcel: { heightMm: 800, widthMm: 600, depthMm: 600, weightGrams: 21000 }, delivery: '2026-12-02', status: 'In customs' },
	{ id: 'DHL-728401842', orderId: 'ORD-1842', network: 'Netherlands', service: 'Standard', parcel: { heightMm: 150, widthMm: 150, depthMm: 150, weightGrams: 450 }, delivery: '2026-11-30', status: 'Delayed' },
	{ id: 'DHL-728401839', orderId: 'ORD-1839', network: 'Netherlands', service: 'Standard', parcel: { heightMm: 450, widthMm: 450, depthMm: 200, weightGrams: 1200 }, delivery: '2026-11-30', status: 'In transit' },
	{ id: 'DHL-728401829', orderId: 'ORD-1829', network: 'Netherlands', service: 'Express', parcel: { heightMm: 300, widthMm: 250, depthMm: 50, weightGrams: 400 }, delivery: '2026-11-28', status: 'Delayed' },
	{ id: 'DHL-728401826', orderId: 'ORD-1826', network: 'Netherlands', service: 'Standard', parcel: { heightMm: 400, widthMm: 300, depthMm: 300, weightGrams: 2500 }, delivery: '2026-11-28', status: 'Damaged' },
	{ id: 'DHL-728401834', orderId: 'ORD-1834', network: 'Netherlands', service: 'Standard', parcel: { heightMm: 300, widthMm: 250, depthMm: 30, weightGrams: 300 }, delivery: '2026-11-28', status: 'Delivered' }
];

// 600, 400, 400 mm and 24000 g → "60 × 40 × 40 cm · 24 kg"
export function formatParcel(parcel: Parcel) {
	const cm = (mm: number) => mm / 10;
	return `${cm(parcel.heightMm)} × ${cm(parcel.widthMm)} × ${cm(parcel.depthMm)} cm · ${parcel.weightGrams / 1000} kg`;
}

export const alerts = [
	{
		id: 'stock-02LW',
		title: 'Stock running low',
		message: 'Mugs (02 L W): 38 left, below the threshold of 50. Christmas rush: orders are up 40% this week.',
		tone: 'danger'
	}
];

export function stockStatus(item: StockItem) {
	if (item.available === 0) return 'Out of stock';
	if (item.available < item.reorderAt) return 'Low stock';
	return 'OK';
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

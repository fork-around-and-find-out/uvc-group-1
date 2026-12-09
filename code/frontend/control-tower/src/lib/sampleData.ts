// Sample data from the high-fidelity prototype (products/prototype).
// There is no backend connection yet: every page reads its data from this file.

export type PartnerId = 'hong-kong' | 'printz' | 'dhl';
export type Urgency = 'High' | 'Medium' | 'Low';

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

export interface Order {
	id: string;
	customer: Customer;
	sku: string;
	product: string;
	// The organisation that has the order right now
	currentOwner: PartnerId;
	status: string;
	expectedDelivery: string;
	// Extra days the order is late; 0 when it is on time
	delayDays: number;
	needsAttention: boolean;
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

export interface Task {
	id: number;
	title: string;
	orderId: string;
	customer: Customer;
	owner: PartnerId;
	urgency: Urgency;
	nextAction: string;
	description: string;
}

export const AS_OF = '24 Nov 2026 · 09:41 CET';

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

const northstar: Customer = { name: 'Northstar Ltd', type: 'B2B', email: 'orders@northstar.example', phone: '+31 10 000 1111' };
const acme: Customer = { name: 'Acme Studio', type: 'B2B', email: 'hello@acme.example', phone: '+31 20 000 2222' };
const bloom: Customer = { name: 'Bloom & Co.', type: 'B2B', email: 'info@bloom.example', phone: '+31 30 000 3333' };
const goodCompany: Customer = { name: 'The Good Company', type: 'B2B', email: 'team@goodcompany.example', phone: '+31 40 000 4444' };
const emma: Customer = { name: 'Emma Wilson', type: 'B2C', email: 'emma.wilson@mail.example', phone: '+31 6 0000 0001' };
const oliver: Customer = { name: 'Oliver Martin', type: 'B2C', email: 'oliver.martin@mail.example', phone: '+31 6 0000 0002' };
const mia: Customer = { name: 'Mia Thompson', type: 'B2C', email: 'mia.thompson@mail.example', phone: '+31 6 0000 0003' };
const liam: Customer = { name: 'Liam Brown', type: 'B2C', email: 'liam.brown@mail.example', phone: '+31 6 0000 0004' };
const sophie: Customer = { name: 'Sophie Taylor', type: 'B2C', email: 'sophie.taylor@mail.example', phone: '+31 6 0000 0005' };

export const openOrderCount = 182;

export const ordersByStatus = [
	{ label: 'Ordered', count: 62, tone: 'primary' },
	{ label: 'In production', count: 76, tone: 'primary-light' },
	{ label: 'Shipped', count: 36, tone: 'primary-lighter' },
	{ label: 'In customs', count: 2, tone: 'warning' },
	{ label: 'Late', count: 6, tone: 'danger' }
];

export const orders: Order[] = [
	{ id: 'ORD-1850', customer: northstar, sku: '02 L W', product: '48 × Personalised mugs', currentOwner: 'printz', status: 'In production', expectedDelivery: '2026-12-01', delayDays: 0, needsAttention: false },
	{ id: 'ORD-1847', customer: northstar, sku: '03 M W', product: '120 × Printed T-shirts', currentOwner: 'printz', status: 'Printer fault', expectedDelivery: '2026-12-02', delayDays: 2, needsAttention: true },
	{ id: 'ORD-1845', customer: acme, sku: '02 L W', product: '200 × Personalised mugs', currentOwner: 'hong-kong', status: 'Stock shortage', expectedDelivery: '2026-12-03', delayDays: 5, needsAttention: true },
	{ id: 'ORD-1842', customer: emma, sku: '02 L W', product: '1 × Personalised mug', currentOwner: 'dhl', status: 'Delayed', expectedDelivery: '2026-11-30', delayDays: 2, needsAttention: true },
	{ id: 'ORD-1839', customer: oliver, sku: '06 M W', product: '2 × Photo cushions', currentOwner: 'dhl', status: 'Shipped', expectedDelivery: '2026-11-30', delayDays: 0, needsAttention: false },
	{ id: 'ORD-1838', customer: bloom, sku: '02 L B', product: '96 × Personalised mugs', currentOwner: 'hong-kong', status: 'In customs', expectedDelivery: '2026-12-01', delayDays: 1, needsAttention: true },
	{ id: 'ORD-1834', customer: mia, sku: '03 L W', product: '1 × Printed T-shirt', currentOwner: 'dhl', status: 'Delivered', expectedDelivery: '2026-11-28', delayDays: 0, needsAttention: false },
	{ id: 'ORD-1831', customer: goodCompany, sku: '06 M B', product: '80 × Photo cushions', currentOwner: 'printz', status: 'In production', expectedDelivery: '2026-12-02', delayDays: 0, needsAttention: false }
];

const allTasks: Task[] = [
	{ id: 1, title: 'Stock shortage', orderId: 'ORD-1845', customer: acme, owner: 'hong-kong', urgency: 'High', nextAction: 'Check stock', description: 'Confirm replenishment for white mugs.' },
	{ id: 2, title: 'Customs hold', orderId: 'ORD-1838', customer: bloom, owner: 'dhl', urgency: 'High', nextAction: 'Send documents', description: 'Commercial invoice is required.' },
	{ id: 3, title: 'Printer fault', orderId: 'ORD-1847', customer: northstar, owner: 'printz', urgency: 'High', nextAction: 'Review capacity', description: 'Confirm backup printer capacity.' },
	{ id: 4, title: 'Rush period', orderId: 'ORD-1850', customer: northstar, owner: 'printz', urgency: 'Medium', nextAction: 'Review schedule', description: 'Review the production schedule.' },
	{ id: 5, title: 'Late shipment', orderId: 'ORD-1829', customer: goodCompany, owner: 'dhl', urgency: 'Medium', nextAction: 'Track shipment', description: 'Request the latest shipment scan.' },
	{ id: 6, title: 'Stock shortage', orderId: 'ORD-1831', customer: goodCompany, owner: 'hong-kong', urgency: 'Medium', nextAction: 'Check alternatives', description: 'Check alternatives for navy cushions.' },
	{ id: 7, title: 'Late shipment', orderId: 'ORD-1842', customer: emma, owner: 'dhl', urgency: 'Medium', nextAction: 'Track shipment', description: 'Confirm the revised delivery date.' },
	{ id: 8, title: 'Damaged in transit', orderId: 'ORD-1826', customer: liam, owner: 'dhl', urgency: 'Medium', nextAction: 'Review damage', description: 'Review photos and replacement options.' },
	{ id: 9, title: 'Rush period', orderId: 'ORD-1849', customer: sophie, owner: 'printz', urgency: 'Low', nextAction: 'Review schedule', description: 'Confirm the promised dispatch date.' }
];

// Business (B2B) tasks come first, then the most urgent ones.
// The pages use the open tasks in tasks.svelte.ts, so a resolved task disappears everywhere.
const urgencyOrder: Urgency[] = ['High', 'Medium', 'Low'];
export const sampleTasks = [...allTasks].sort(
	(a, b) =>
		Number(a.customer.type === 'B2C') - Number(b.customer.type === 'B2C') ||
		urgencyOrder.indexOf(a.urgency) - urgencyOrder.indexOf(b.urgency)
);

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

export const updates = [
	{ time: '09:38', title: 'ORD-1850 moved to production', detail: 'PRINTZ · 48 personalised mugs' },
	{ time: '09:24', title: 'ORD-1839 collected by DHL', detail: 'Tracking details shared with customer' },
	{ time: '09:12', title: 'Stock count updated', detail: 'Hong Kong · White ceramic mugs' },
	{ time: '08:56', title: 'ORD-1834 delivered', detail: 'Proof of delivery received' }
];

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

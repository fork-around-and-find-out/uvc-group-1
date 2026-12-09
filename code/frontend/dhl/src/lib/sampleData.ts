// Sample data for DHL. Routes, statuses, weights (grams) and dimensions (millimetres) follow the
// dhl-service (code/backend/dhl-service). There is no backend connection yet: the page reads this file.

export interface DhlOrder {
	id: string;
	gfuOrderId: number;
	route: string;
	status: string;
	weightGrams: number;
	heightMillimeters: number;
	widthMillimeters: number;
	depthMillimeters: number;
	// Not stored in the dhl-service yet
	fragile: boolean;
}

export const AS_OF = '24 Nov 2026 · 09:41 CET';

// Only orders DHL still has: received, being processed or on the road (not delivered or cancelled)
export const orders: DhlOrder[] = [
	{ id: 'DHL-880001', gfuOrderId: 100001, route: 'Hong Kong - warehouse', status: 'Shipped', weightGrams: 24000, heightMillimeters: 600, widthMillimeters: 400, depthMillimeters: 400, fragile: true },
	{ id: 'DHL-880002', gfuOrderId: 100002, route: 'Hong Kong - warehouse', status: 'Processing', weightGrams: 18500, heightMillimeters: 500, widthMillimeters: 400, depthMillimeters: 400, fragile: false },
	{ id: 'DHL-880003', gfuOrderId: 100003, route: 'warehouse - PRINTZ', status: 'Shipped', weightGrams: 6200, heightMillimeters: 400, widthMillimeters: 300, depthMillimeters: 300, fragile: true },
	{ id: 'DHL-880004', gfuOrderId: 100004, route: 'warehouse - PRINTZ', status: 'Received', weightGrams: 3100, heightMillimeters: 300, widthMillimeters: 300, depthMillimeters: 200, fragile: false },
	{ id: 'DHL-880005', gfuOrderId: 100005, route: 'PRINTZ - customer', status: 'Shipped', weightGrams: 450, heightMillimeters: 150, widthMillimeters: 150, depthMillimeters: 150, fragile: true },
	{ id: 'DHL-880006', gfuOrderId: 100006, route: 'PRINTZ - customer', status: 'Received', weightGrams: 300, heightMillimeters: 300, widthMillimeters: 250, depthMillimeters: 30, fragile: false },
	{ id: 'DHL-880007', gfuOrderId: 100007, route: 'PRINTZ - customer', status: 'Processing', weightGrams: 900, heightMillimeters: 400, widthMillimeters: 400, depthMillimeters: 150, fragile: false },
	{ id: 'DHL-880008', gfuOrderId: 100008, route: 'Hong Kong - warehouse', status: 'Received', weightGrams: 12000, heightMillimeters: 500, widthMillimeters: 400, depthMillimeters: 300, fragile: true }
];

// Only the route from Hong Kong crosses a border; the other routes stay in the Netherlands
export function isInternational(order: DhlOrder) {
	return order.route.startsWith('Hong Kong');
}

export function ordersFor(filter: string) {
	if (filter === 'international') return orders.filter((order) => isInternational(order));
	if (filter === 'domestic') return orders.filter((order) => !isInternational(order));
	if (filter === 'fragile') return orders.filter((order) => order.fragile);
	return orders;
}

// 600, 400, 400 mm → "60 × 40 × 40 cm"
export function formatDimensions(order: DhlOrder) {
	const cm = (mm: number) => mm / 10;
	return `${cm(order.heightMillimeters)} × ${cm(order.widthMillimeters)} × ${cm(order.depthMillimeters)} cm`;
}

// 24000 → "24 kg", 450 → "0.45 kg"
export function formatWeight(grams: number) {
	return `${grams / 1000} kg`;
}

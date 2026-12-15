// What the DHL page shows, made from the orders of the dhl-service (src/lib/api.ts),
// and the filter and format functions. Weights are in grams, dimensions in millimetres, as in the dhl-service.
import type { ApiDhlOrder, ApiDhlStatus } from './api.ts';

export interface DhlOrder {
	id: number;
	gfuOrderId: number;
	route: string;
	statusId: number;
	// "Received" for the dhl-service's "received"
	status: string;
	weightGrams: number;
	heightMillimeters: number;
	widthMillimeters: number;
	depthMillimeters: number;
	fragile: boolean;
}

// The orders DHL no longer has; the page only shows the ones it still has (received, processing, shipped)
const FINISHED_STATUSES = ['delivered', 'cancelled'];

// "received" → "Received"
export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function toDhlOrders(rows: ApiDhlOrder[]): DhlOrder[] {
	return rows
		.filter((row) => !FINISHED_STATUSES.includes(row.orderStatus.label.toLowerCase()))
		.map(({ orderStatus, ...row }) => ({ ...row, statusId: orderStatus.id, status: capitalise(orderStatus.label) }));
}

// The name of a status in the status picker: "Staff shortage (+2 days)"
export function statusOptionLabel(status: ApiDhlStatus) {
	const delay = status.delayDays > 0 ? ` (+${status.delayDays} day${status.delayDays === 1 ? '' : 's'})` : '';
	return `${capitalise(status.label)}${delay}`;
}

// Only the route from Hong Kong crosses a border; the other routes stay in the Netherlands
export function isInternational(order: DhlOrder) {
	return order.route.startsWith('Hong Kong');
}

// The statuses the picker of an order offers: only an order from Hong Kong goes through customs
export function statusesFor(order: DhlOrder, statuses: ApiDhlStatus[]) {
	return statuses.filter((status) => status.label !== 'stuck in customs' || isInternational(order) || status.id === order.statusId);
}

export function ordersFor(orders: DhlOrder[], filter: string) {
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

// When the data was loaded: "09 Dec 2026 · 19:45 CET"
export function formatLoadedAt(date: Date) {
	const time = date.toLocaleString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Amsterdam'
	});
	return `${time.replace(', ', ' · ')} CET`;
}

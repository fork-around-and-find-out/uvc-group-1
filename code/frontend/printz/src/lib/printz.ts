// What the PRINTZ page shows, made from the orders of the printz-service and the webshop orders they belong to
// (src/lib/api.ts), and the filter function.
import { API_URL, type ApiPrintzOrder, type WebshopOrderPart } from './api.ts';

export interface Customisation {
	text: string;
	textColour: string;
	textSize: string;
	// The image to print, if there is one: its file name and where to open it
	image?: { name: string; url: string };
}

// A full URL is used as it is; a path is a file of the webshop-service, reached through the API gateway
const imageUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL}/webshop/${path.replace(/^\//, '')}`);

// One row per product: a PRINTZ order prints every product of its webshop (GFU) order
export interface PrintzRow {
	// The PRINTZ order number; a GFU order with several products has several rows with the same number
	id: number;
	gfuOrderId: number;
	// US-014: B2B orders are produced first; the rows keep the order of the printz-service, which puts them first
	customerType: 'B2B' | 'B2C';
	// From the webshop; null when the webshop has no such order or can't be reached
	sku: string | null;
	product: string | null;
	quantity: number | null;
	// Ready-made products are sent to PRINTZ too, without customisation
	customisation: Customisation | null;
	statusId: number;
	status: string;
	// The days the status adds to the delivery, e.g. 2 for Delayed
	delay: number;
}

// The last status of PRINTZ: the order is finished and DHL is booked to collect it
export const READY_FOR_PICKUP = 'Ready for Pickup';

// "white" → "White"
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The webshop stores a text size as S, M or L and names sizes Small, Medium and Large; any other size is shown as it is
const SIZE_NAMES: Record<string, string> = { S: 'Small', M: 'Medium', L: 'Large' };
const sizeName = (size: string) => SIZE_NAMES[size.trim().toUpperCase()] ?? size;

function customisationOf(part: WebshopOrderPart): Customisation | null {
	if (!part.orderPartText) return null;
	return {
		text: part.orderPartText.text,
		textColour: capitalise(part.orderPartText.color),
		textSize: sizeName(part.orderPartText.size),
		image: part.image ? { name: part.image.path.split('/').pop() ?? part.image.path, url: imageUrl(part.image.path) } : undefined
	};
}

// partsOf gives the products of a GFU order, or null when they are unknown
export function toRows(orders: ApiPrintzOrder[], partsOf: (gfuOrderId: number) => WebshopOrderPart[] | null): PrintzRow[] {
	return orders.flatMap((order): PrintzRow[] => {
		const base = {
			id: order.id,
			gfuOrderId: order.gfuOrderId,
			customerType: order.customerType ?? 'B2C',
			statusId: order.status.id,
			status: order.status.label,
			delay: order.status.delay
		};
		const parts = partsOf(order.gfuOrderId);
		if (!parts || parts.length === 0) return [{ ...base, sku: null, product: null, quantity: null, customisation: null }];
		return parts.map((part) => ({
			...base,
			sku: part.sku,
			product: part.product.title,
			quantity: part.quantity,
			// Ready-made products are never customised, even if a text was stored
			customisation: part.product.customizable ? customisationOf(part) : null
		}));
	});
}

// A PRINTZ order with several products has several rows in a row; its status is changed on the first one
export const isFirstRowOfOrder = (rows: PrintzRow[], index: number) => index === 0 || rows[index - 1].id !== rows[index].id;

export function rowsFor(rows: PrintzRow[], filter: string) {
	if (filter === 'to-do') return rows.filter((row) => row.status !== READY_FOR_PICKUP);
	if (filter === 'ready') return rows.filter((row) => row.status === READY_FOR_PICKUP);
	if (filter === 'customised') return rows.filter((row) => row.customisation);
	return rows;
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

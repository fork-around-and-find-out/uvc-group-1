// What the PRINTZ page shows, made from the orders of the printz-service and the webshop orders they belong to
// (src/lib/api.ts), and the filter function.
import type { ApiPrintzOrder, WebshopOrderPart } from './api.ts';

export interface Customisation {
	text: string;
	textColour: string;
	// The file name of the image to print, if there is one
	image?: string;
}

// One row per product: a PRINTZ order prints every product of its webshop (GFU) order
export interface PrintzRow {
	// The PRINTZ order number; a GFU order with several products has several rows with the same number
	id: number;
	gfuOrderId: number;
	// From the webshop; null when the webshop has no such order or can't be reached
	sku: string | null;
	product: string | null;
	quantity: number | null;
	// Ready-made products are sent to PRINTZ too, without customisation
	customisation: Customisation | null;
	status: string;
}

// Once DHL has collected the printed products they have left PRINTZ; every other status means they are at PRINTZ
export const PICKED_UP = 'Picked up';

// "white" → "White"
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function customisationOf(part: WebshopOrderPart): Customisation | null {
	if (!part.orderPartText) return null;
	return {
		text: part.orderPartText.text,
		textColour: capitalise(part.orderPartText.color),
		image: part.image?.path.split('/').pop()
	};
}

// partsOf gives the products of a GFU order, or null when they are unknown
export function toRows(orders: ApiPrintzOrder[], partsOf: (gfuOrderId: number) => WebshopOrderPart[] | null): PrintzRow[] {
	return orders.flatMap((order): PrintzRow[] => {
		const base = { id: order.id, gfuOrderId: order.gfuOrderId, status: order.status.label };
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

export function rowsFor(rows: PrintzRow[], filter: string) {
	if (filter === 'at-printz') return rows.filter((row) => row.status !== PICKED_UP);
	if (filter === 'picked-up') return rows.filter((row) => row.status === PICKED_UP);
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

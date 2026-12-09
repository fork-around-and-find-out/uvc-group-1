// Sample data for PRINTZ. Statuses follow the printz-service (code/backend/printz-service); the SKUs are
// the webshop products. There is no backend connection yet: the page reads its data from this file.

export interface Customisation {
	text: string;
	textColour: string;
	image?: string;
}

export interface PrintzOrder {
	// PRINTZ has one order per product (order part), so one GFU order can have several PRINTZ orders
	id: number;
	gfuOrderId: number;
	sku: string;
	product: string;
	quantity: number;
	// Ready-made products are sent to PRINTZ too, without customisation
	customisation?: Customisation;
	// The date the blanks arrived at PRINTZ, or are expected to arrive (while the status is "Awaiting blanks")
	arrivalDate: string;
	status: string;
}

export const AS_OF = '24 Nov 2026 · 09:41 CET';

// The status is the one source of truth; where the blanks are follows from it:
// - Awaiting blanks: the webshop sent the order straight away, but the blanks are still on their way
// - Received … Ready for pickup: the blanks are at PRINTZ
// - Picked up: DHL has collected the printed products, so they have left PRINTZ
// ("Awaiting blanks" is not in the printz-service yet; the other statuses are)
export const AWAITING_BLANKS = 'Awaiting blanks';
export const AT_PRINTZ = ['Received', 'Printing', 'Quality check', 'Delayed', 'Ready for pickup'];
export const PICKED_UP = 'Picked up';

export const orders: PrintzOrder[] = [
	// GFU order 100001 has two products, so PRINTZ gets two orders: one for the teddy bears, one for the mugs
	{ id: 1, gfuOrderId: 100001, sku: '01-S-P-00', product: 'Teddy bear · Small · Pink', quantity: 20, customisation: { text: 'Team Northstar', textColour: 'White' }, arrivalDate: '2026-11-24', status: 'Printing' },
	{ id: 2, gfuOrderId: 100001, sku: '02-L-W-00', product: 'Mug · Large · White', quantity: 20, customisation: { text: 'Team Northstar', textColour: 'Blue', image: 'northstar-logo.png' }, arrivalDate: '2026-11-28', status: AWAITING_BLANKS },
	{ id: 3, gfuOrderId: 100002, sku: '02-L-W-01', product: '"Best Boss" mug', quantity: 1, arrivalDate: '2026-11-27', status: AWAITING_BLANKS },
	{ id: 4, gfuOrderId: 100003, sku: '03-M-B-00', product: 'Shirt · Medium · Black', quantity: 1, customisation: { text: 'Give Me Chocolate', textColour: 'Pink' }, arrivalDate: '2026-11-22', status: 'Quality check' },
	{ id: 5, gfuOrderId: 100004, sku: '06-M-W-00', product: 'Cushion · Medium · White', quantity: 2, customisation: { text: 'Our first home', textColour: 'Black', image: 'family-photo.jpg' }, arrivalDate: '2026-11-21', status: 'Delayed' },
	{ id: 6, gfuOrderId: 100005, sku: '02-L-B-00', product: 'Mug · Large · Black', quantity: 48, customisation: { text: 'Bloom & Co.', textColour: 'White' }, arrivalDate: '2026-11-20', status: 'Ready for pickup' },
	{ id: 7, gfuOrderId: 100006, sku: '03-M-B-01', product: '"Give Me Chocolate" shirt', quantity: 3, arrivalDate: '2026-11-19', status: PICKED_UP },
	{ id: 8, gfuOrderId: 100007, sku: '03-M-P-00', product: 'Shirt · Medium · Pink', quantity: 1, customisation: { text: 'Mia 30', textColour: 'Black' }, arrivalDate: '2026-11-24', status: 'Received' }
];

// Whether the blanks have reached PRINTZ, worked out from the status
export function blanksArrived(order: PrintzOrder) {
	return order.status !== AWAITING_BLANKS;
}

export function ordersFor(filter: string) {
	if (filter === 'at-printz') return orders.filter((order) => AT_PRINTZ.includes(order.status));
	if (filter === 'on-the-way') return orders.filter((order) => order.status === AWAITING_BLANKS);
	if (filter === 'picked-up') return orders.filter((order) => order.status === PICKED_UP);
	if (filter === 'customised') return orders.filter((order) => order.customisation);
	return orders;
}

// "2026-11-28" → "28 Nov 2026"
export function formatDate(isoDate: string) {
	return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

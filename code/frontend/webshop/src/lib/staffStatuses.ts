// The statuses the webshop's staff can move an order to, following the same rules as the webshop-service
// (POST /orders/:id/status), so the page only offers moves that will be accepted
import { STATUS, WEBSHOP_STATUSES, hasStatus, type Order, type OrderStatus } from './api.ts';
import { formatDeliveryDate } from './delivery.ts';
import { statusText } from './orders.ts';

export interface StatusChoice {
	group: string;
	statuses: OrderStatus[];
}

const labelled = (statuses: OrderStatus[], labels: string[]) =>
	labels
		.map((label) => statuses.find((status) => hasStatus({ status }, label)))
		.filter((status): status is OrderStatus => status !== undefined);

export function statusChoices(order: Order, statuses: OrderStatus[]): StatusChoice[] {
	// Still at the webshop: its own statuses after the one it has (a delayed payment doesn't go back to placed, so
	// its delay is added once); 'processed' hands the order to the warehouse and PRINTZ, which need a product
	if (hasStatus(order, STATUS.placed, STATUS.paymentDelayed)) {
		const later = WEBSHOP_STATUSES.slice(WEBSHOP_STATUSES.findIndex((label) => hasStatus(order, label)) + 1);
		const allowed = order.orderParts.length > 0 ? later : later.filter((label) => label !== STATUS.processed);
		return [{ group: 'At the webshop', statuses: labelled(statuses, allowed) }];
	}
	// Gone to the warehouse: the webshop-service reads in transit and delivered from DHL; after that, the customer moves it on
	return [];
}

// Why the staff can't move an order on: it has no products yet, DHL has it until it delivered the order, then the customer
export function whoMovesItOn(order: Order): string {
	if (hasStatus(order, STATUS.placed, STATUS.paymentDelayed)) return 'Needs a product first';
	return hasStatus(order, STATUS.processed, STATUS.inTransit) ? 'Comes from DHL' : 'Set by the customer';
}

// What the staff page says once a status changed: the new status, that a processed order went on to the
// warehouse and PRINTZ, and the new expected delivery when the status's delay moved it
export function changeMessage(before: Order, after: Order): string {
	const moved = after.estimatedDelivery !== null && after.estimatedDelivery !== before.estimatedDelivery;
	return [
		`Order #${after.id} is now “${statusText(after.status.label)}”.`,
		hasStatus(after, STATUS.processed) ? 'It was handed over to the warehouse and PRINTZ.' : '',
		moved ? `Its expected delivery moved to ${formatDeliveryDate(new Date(after.estimatedDelivery!))}.` : ''
	]
		.filter(Boolean)
		.join(' ');
}

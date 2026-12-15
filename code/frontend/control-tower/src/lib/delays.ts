// The delay alert (US-026): as soon as an organisation reports a delay, the Dashboard and that organisation's page
// show an alert with the order number, its owner, status, B2B or B2C, why and how much later it arrives.
import type { ApiDelay } from './api.ts';
import { formatDay, partnerFor, type OrderView } from './controlTower.svelte.ts';
import type { PartnerId } from './sampleData.ts';

export interface DelayAlert {
	// The id of the newest delay, so a closed alert pops up again when the next delay is reported
	id: string;
	title: string;
	message: string;
	tone: string;
	link: { href: string; label: string };
}

// One alert for all the delays, so it doesn't cover the page: the newest delay in full, and how many other orders
// are delayed. Only orders the customer doesn't have yet count; delays is newest first.
// With a partner, only the delays that organisation reported, for its own page.
// Every delay also has its own task on the Tasks page, with the details.
export function delayAlerts(delays: ApiDelay[], orders: OrderView[], partner?: PartnerId): DelayAlert[] {
	const orderById = new Map(orders.map((order) => [order.id, order]));
	const open = delays.filter((delay) => {
		const order = orderById.get(delay.orderId);
		if (!order || order.delivered) return false;
		return !partner || partnerFor(delay.author) === partner;
	});
	if (open.length === 0) return [];

	const newest = open[0];
	const order = orderById.get(newest.orderId)!;
	const days = `${newest.days} ${newest.days === 1 ? 'day' : 'days'}`;
	const onPurchaseOrder = newest.purchaseOrderId === null ? '' : ` on PO-${newest.purchaseOrderId}`;
	const why = newest.reason ? ` (${newest.reason})` : '';
	// Unknown when the webshop can't be reached
	const type = order.customer ? ` · ${order.customer.type}` : '';

	// The other delayed orders, each once
	const others = [...new Set(open.map((delay) => delay.orderId))].filter((id) => id !== order.id);
	const more =
		others.length === 0
			? ''
			: ` +${others.length} more delayed ${others.length === 1 ? 'order' : 'orders'}: ${others.map((id) => `#${id}`).join(', ')}`;

	return [
		{
			id: `delay-${newest.id}`,
			title: `Order #${order.id} is delayed`,
			message:
				`${newest.author} reported a delay of ${days}${onPurchaseOrder}${why}. ` +
				`Owner: ${order.ownerName} · Status: ${order.status}${type} · Now expected on ${formatDay(order.estimatedDelivery)}.${more}`,
			// A business customer's order is the most urgent
			tone: open.some((delay) => orderById.get(delay.orderId)?.customer?.type === 'B2B') ? 'danger' : 'warning',
			link: { href: '/tasks', label: 'View tasks →' }
		}
	];
}

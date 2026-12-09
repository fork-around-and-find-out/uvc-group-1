import { error } from '@sveltejs/kit';
import { orders } from '#lib/sampleData.ts';

// Finds the order for /orders/ORD-1842 and the pages below it (return, confirmation);
// an unknown order number shows the "Page not found" page
export function load({ params }) {
	const order = orders.find((o) => o.id === params.id);
	if (!order) error(404, 'Order not found');
	return { order };
}

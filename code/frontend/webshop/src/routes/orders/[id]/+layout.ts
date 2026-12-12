import { error } from '@sveltejs/kit';
import { getOrder, type Order } from '#lib/api.ts';

// Gets the order for /orders/12 and the pages below it (return, confirmation) from the webshop-service.
// An unknown order number shows the "Page not found" page; a webshop-service that can't be reached "Something went wrong".
export async function load({ params, fetch }) {
	let order: Order | null;
	try {
		order = await getOrder(params.id, fetch);
	} catch (err) {
		console.error('Could not load the order:', err);
		error(503, 'The order could not be loaded');
	}
	if (!order) error(404, 'Order not found');
	return { order };
}

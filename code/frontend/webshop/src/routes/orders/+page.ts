import { getCustomerOrders } from '#lib/api.ts';
import { session } from '#lib/session.svelte.ts';

// The logged-in customer's orders from the webshop-service, newest first. Without a customer the page asks to log in;
// when the webshop-service can't be reached, orders is null and the page says so.
export async function load({ fetch }) {
	const customer = session.customer;
	if (!customer) return { customer, orders: [] };
	try {
		return { customer, orders: await getCustomerOrders(customer.id, fetch) };
	} catch (err) {
		console.error('Could not load the orders:', err);
		return { customer, orders: null };
	}
}

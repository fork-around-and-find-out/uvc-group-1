import { redirect } from '@sveltejs/kit';
import { getOrderStatuses, getOrders, isStaffToken } from '#lib/api.ts';
import { endStaffSession, session } from '#lib/session.svelte.ts';

// Only for the webshop's staff: anyone else, also a logged-in customer, goes to the login page, with staff chosen. The auth-service
// checks the token each time, so an expired login (or one typed into localStorage) doesn't open the page.
// Then every order and every status from the webshop-service, newest order first.
// When a service can't be reached, orders is null and the page says so.
export async function load({ fetch }) {
	try {
		if (session.staff && (await isStaffToken(session.staff.token, fetch))) {
			const [orders, statuses] = await Promise.all([getOrders(fetch), getOrderStatuses(fetch)]);
			return { orders: orders.reverse(), statuses };
		}
	} catch (err) {
		console.error('Could not load the orders:', err);
		return { orders: null, statuses: [] };
	}
	endStaffSession();
	redirect(307, '/login?as=staff');
}

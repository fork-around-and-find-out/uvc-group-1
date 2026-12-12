// Who is logged in, shared by every page: a customer, and apart from that the webshop's staff. Both are kept in the
// browser's localStorage, so a page reload keeps them logged in.
// - The customer: the webshop-service has no sessions or tokens for customers yet, so this only remembers who logged
//   in, so My orders and the checkout know whose orders they are.
// - The staff: the auth-service's token, which the webshop-service checks on everything only the staff can do.
import type { Customer, StaffLogin } from './api.ts';

const CUSTOMER_KEY = 'gifts-4-u-customer';
const STAFF_KEY = 'gifts-4-u-staff';

// localStorage is missing outside a browser (e.g. in the tests) and can refuse access (e.g. private browsing)
function stored<T>(key: string): T | null {
	try {
		const saved = globalThis.localStorage?.getItem(key);
		return saved ? JSON.parse(saved) : null;
	} catch {
		return null;
	}
}

function store(key: string, value: unknown) {
	try {
		if (value) globalThis.localStorage?.setItem(key, JSON.stringify(value));
		else globalThis.localStorage?.removeItem(key);
	} catch {
		// Not remembered after a reload, but logged in until then
	}
}

export const session: { customer: Customer | null; staff: StaffLogin | null } = $state({
	customer: stored<Customer>(CUSTOMER_KEY),
	staff: stored<StaffLogin>(STAFF_KEY)
});

export function startSession(customer: Customer) {
	session.customer = customer;
	store(CUSTOMER_KEY, customer);
}

export function endSession() {
	session.customer = null;
	store(CUSTOMER_KEY, null);
}

export function startStaffSession(staff: StaffLogin) {
	session.staff = staff;
	store(STAFF_KEY, staff);
}

export function endStaffSession() {
	session.staff = null;
	store(STAFF_KEY, null);
}

// Where to go after logging in or registering: back to the page that asked for it (e.g. /login?next=/checkout),
// but only to a page of the webshop itself
export function nextPage(url: { searchParams: { get(name: string): string | null } }, fallback = '/orders') {
	const next = url.searchParams.get('next');
	return next?.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

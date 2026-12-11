// The customer who is logged in, shared by every page. It is kept in the browser's localStorage,
// so a page reload keeps them logged in. The webshop-service has no sessions or tokens yet: this only
// remembers who logged in, so My orders and the checkout know whose orders they are.
import type { Customer } from './api.ts';

const STORAGE_KEY = 'gifts-4-u-customer';

// localStorage is missing outside a browser (e.g. in the tests) and can refuse access (e.g. private browsing)
function stored(): Customer | null {
	try {
		const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
		return saved ? JSON.parse(saved) : null;
	} catch {
		return null;
	}
}

function store(customer: Customer | null) {
	try {
		if (customer) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(customer));
		else globalThis.localStorage?.removeItem(STORAGE_KEY);
	} catch {
		// Not remembered after a reload, but logged in until then
	}
}

export const session: { customer: Customer | null } = $state({ customer: stored() });

export function startSession(customer: Customer) {
	session.customer = customer;
	store(customer);
}

export function endSession() {
	session.customer = null;
	store(null);
}

// Where to go after logging in or registering: back to the page that asked for it (e.g. /login?next=/checkout),
// but only to a page of the webshop itself
export function nextPage(url: { searchParams: { get(name: string): string | null } }, fallback = '/orders') {
	const next = url.searchParams.get('next');
	return next?.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

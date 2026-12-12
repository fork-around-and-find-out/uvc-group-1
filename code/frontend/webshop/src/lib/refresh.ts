// Keeps a page that is left open up to date: the webshop-service only learns that DHL has the order or delivered it,
// or that its expected delivery moved, when the order is read, so an open page asks again now and then.

// How often an open page asks again
export const REFRESH_MS = 10_000;

// Calls refresh every intervalMs while the tab is visible, and straight away when the customer comes back to the tab
// (e.g. from the DHL portal). A refresh that fails keeps what the page shows, and the next one tries again; a refresh
// that is still running isn't started twice. Returns the function that stops it, for an $effect to return.
export function keepFresh(refresh: () => Promise<unknown>, intervalMs = REFRESH_MS): () => void {
	let running = false;
	const run = async () => {
		if (running || document.visibilityState === 'hidden') return;
		running = true;
		try {
			await refresh();
		} catch {
			// The page keeps what it shows until the next refresh
		} finally {
			running = false;
		}
	};
	const onVisible = () => {
		if (document.visibilityState === 'visible') run();
	};
	const timer = setInterval(run, intervalMs);
	document.addEventListener('visibilitychange', onVisible);
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', onVisible);
	};
}

// Whether an order read again is at least as new as the one the page shows, so a slow answer that was asked for
// before the customer confirmed receipt doesn't put the old status back
export const isNewer = (fresh: { updatedAt: string }, shown: { updatedAt: string }) =>
	Date.parse(fresh.updatedAt) >= Date.parse(shown.updatedAt);

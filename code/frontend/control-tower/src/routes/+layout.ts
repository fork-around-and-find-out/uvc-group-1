import { loadControlTower } from '#lib/controlTower.svelte.ts';

// The pages run in the browser only (no server rendering), like a classic single-page app
export const ssr = false;

// Loads the orders, tasks and status changes from the control-tower-service (through the API gateway)
// when the Control Tower opens; every page reads them from #lib/controlTower.svelte.ts.
// After that +layout.svelte keeps them up to date.
// When the backend can't be reached the pages still open and say so.
export async function load({ fetch }) {
	await loadControlTower(fetch);
}

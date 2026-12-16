// Runs once before the tests: checks that the application is deployed, so a missing deployment fails at once with
// what to do, instead of every test timing out on a page that doesn't open
import { GATEWAY_URL, PORTALS } from './urls.ts';

async function answers(url: string) {
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
		return response.ok;
	} catch {
		return false;
	}
}

export default async function globalSetup() {
	const urls = [`${GATEWAY_URL}/health`, ...Object.values(PORTALS)];
	const results = await Promise.all(urls.map(async (url) => ({ url, ok: await answers(url) })));
	const down = results.filter((result) => !result.ok).map((result) => result.url);
	if (down.length > 0) {
		throw new Error(
			`The application is not deployed: ${down.join(', ')} did not answer.\n` +
				'Deploy it first with `npm run deploy` (in code/system-tests), then run the tests again.'
		);
	}
}

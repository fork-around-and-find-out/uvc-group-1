import { defineConfig, devices } from '@playwright/test';

// The system tests run against the deployed application (`npm run deploy`), not against servers they start themselves.
// Every test is a story of one or more people using their portals; the services pass the order on between them.
export default defineConfig({
	testDir: './tests',
	// Fails at once, with what to do, when the application isn't deployed
	globalSetup: './tests/support/globalSetup.ts',
	// One test at a time: they share one deployment, and the order flows of two tests at once would make the portals'
	// tables (and the stock) change under each other
	workers: 1,
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	// A flow passes an order through up to six portals
	timeout: 4 * 60_000,
	expect: { timeout: 15_000 },
	reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
	use: {
		...devices['Desktop Chrome'],
		// Every date the portals show is in CET (NFR7), and every one of them formats in en-GB
		timezoneId: 'Europe/Amsterdam',
		locale: 'en-GB',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	}
});

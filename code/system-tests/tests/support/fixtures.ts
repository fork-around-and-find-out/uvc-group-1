// The people in the tests, each with their own page: the customer in the webshop, and the staff of every organisation in
// its own portal. A page only opens when a test asks for that person.
//
// The organisations' portals are on different addresses, so their pages share nothing even in one browser. The
// customer and the webshop's staff use the same portal, so the staff get a browser of their own.
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

interface People {
	customer: Page;
	webshopStaff: Page;
	warehouse: Page;
	dhl: Page;
	printz: Page;
	hongKong: Page;
	controlTower: Page;
}

const ownPage = async ({ context }: { context: BrowserContext }, use: (page: Page) => Promise<void>) => {
	await use(await context.newPage());
};

export const test = base.extend<People>({
	customer: ownPage,
	warehouse: ownPage,
	dhl: ownPage,
	printz: ownPage,
	hongKong: ownPage,
	controlTower: ownPage,
	webshopStaff: async ({ browser, locale, timezoneId }, use) => {
		const context = await browser.newContext({ locale, timezoneId });
		await use(await context.newPage());
		await context.close();
	}
});

export { expect };

// The portals of the warehouse, DHL, PRINTZ and Hong Kong load their data once, when they open, like most dashboards.
// So, like their staff, the tests open the page again until what another organisation did shows up.
// `check` should use a short timeout: each try waits that long before the page is opened again.
export async function reloadUntil(page: Page, check: () => Promise<void>, timeout = 45_000) {
	await expect(async () => {
		await page.reload();
		await check();
	}).toPass({ timeout, intervals: [1_000, 2_000, 3_000] });
}

// A short wait for one try of reloadUntil
export const SHORT = { timeout: 3_000 };

// A pattern for a table cell that holds exactly this text, or that starts with it (followed by more, like a "B2B" note)
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const exactly = (text: string) => new RegExp(`^\\s*${escape(text)}\\s*$`);
export const startsWith = (text: string) => new RegExp(`^\\s*${escape(text)}(?!\\w)`);

// The rows of a portal's table whose column `column` (counted from 1) holds `text`
export const rowsWhere = (page: Page, column: number, text: RegExp) =>
	page.locator('tbody tr').filter({ has: page.locator(`td:nth-child(${column})`, { hasText: text }) });

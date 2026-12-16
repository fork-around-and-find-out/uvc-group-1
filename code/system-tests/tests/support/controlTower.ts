// What GIFTS-4-U's staff see in the Control Tower (http://localhost:5273). It only shows what the other services report
// to it, and loads it all again every 5 seconds, so its pages stay open while the order moves on.
import type { Locator, Page } from '@playwright/test';
import { exactly, expect, rowsWhere, startsWith } from './fixtures.ts';
import { PORTALS } from './urls.ts';

// The order's row on the Orders page, found with the search box's query (/orders?q=#114)
export async function openControlTowerOrder(page: Page, orderId: number) {
	await page.goto(`${PORTALS.controlTower}/orders?q=${encodeURIComponent(`#${orderId}`)}`);
	const row = rowsWhere(page, 1, exactly(`#${orderId}`));
	await expect(row).toBeVisible();
	return row;
}

// The columns of the Orders page: Order, Customer, SKU, Product, Current owner, Status, Expected delivery
export const currentOwner = (row: Locator) => row.getByRole('cell').nth(4);
export const orderStatus = (row: Locator) => row.getByRole('cell').nth(5);
export const expectedDelivery = (row: Locator) => row.getByRole('cell').nth(6);

export async function openControlTowerTasks(page: Page) {
	await page.goto(`${PORTALS.controlTower}/tasks`);
	await expect(page.getByRole('heading', { name: 'Tasks & exceptions' })).toBeVisible();
}

// The open tasks of an order on the Tasks page that say this
export const controlTowerTasks = (page: Page, orderId: number, says: string | RegExp) =>
	rowsWhere(page, 2, startsWith(`#${orderId}`)).filter({ hasText: says });

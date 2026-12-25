// What the staff of the warehouse, DHL, PRINTZ and Hong Kong do in their portals. Each portal has one table, with a
// status picker in every row; picking a status saves it straight away.
import type { Page } from '@playwright/test';
import { SHORT, exactly, expect, reloadUntil, rowsWhere, startsWith } from './fixtures.ts';
import { PORTALS } from './urls.ts';

// --- Warehouse (http://localhost:5275): Received → Picking → Packed → Ready for pickup, or Delayed

// The status picker of a warehouse order: the order's id, as the webshop gave it
export const warehouseStatusPicker = (page: Page, orderId: number) => page.getByLabel(`Status of order ${orderId}`, { exact: true });

// Opens the warehouse's orders until the order is there
export async function openWarehouseOrder(page: Page, orderId: number) {
	await page.goto(PORTALS.warehouse);
	await reloadUntil(page, () => expect(warehouseStatusPicker(page, orderId)).toBeVisible(SHORT));
	return page.getByRole('row').filter({ has: warehouseStatusPicker(page, orderId) });
}

export async function setWarehouseStatus(page: Page, orderId: number, status: string) {
	const row = await openWarehouseOrder(page, orderId);
	await warehouseStatusPicker(page, orderId).selectOption({ label: status });
	await expect(row.getByRole('cell').nth(4)).toContainText(status);
	await expect(page.getByRole('alert')).toHaveCount(0);
}

// The purchase order the warehouse made for a customer order that it had too few of: "PO-100005" → 100005
export async function purchaseOrderFor(page: Page, orderId: number): Promise<number> {
	await page.goto(`${PORTALS.warehouse}/purchase-orders`);
	const row = rowsWhere(page, 5, exactly(String(orderId)));
	await reloadUntil(page, () => expect(row).toHaveCount(1, SHORT));
	const number = (await row.getByRole('cell').first().textContent())?.trim() ?? '';
	expect(number).toMatch(/^PO-\d+$/);
	return Number(number.slice('PO-'.length));
}

// Once DHL delivered a purchase order, the warehouse confirms it arrived
export async function confirmReception(page: Page, purchaseOrderId: number) {
	await page.goto(`${PORTALS.warehouse}/purchase-orders`);
	const row = rowsWhere(page, 1, exactly(`PO-${purchaseOrderId}`));
	const button = row.getByRole('button', { name: 'Confirm reception' });
	await reloadUntil(page, () => expect(button).toBeVisible(SHORT));
	await button.click();
	await expect(row.getByRole('cell').nth(7)).toHaveText('Received');
}

// --- DHL (http://localhost:5276): every shipment travels one route

export type Route = 'Hong Kong → warehouse' | 'warehouse → PRINTZ' | 'PRINTZ → customer';

// A shipment of a customer order (its id), or on the route from Hong Kong of a purchase order ("PO-100005")
export const dhlShipment = (page: Page, gfuOrder: number | string, route: Route) =>
	rowsWhere(page, 2, exactly(String(gfuOrder))).filter({ has: page.locator('td:nth-child(3)', { hasText: route }) });

// Opens DHL's shipments until DHL has this one
export async function openDhlShipment(page: Page, gfuOrder: number | string, route: Route) {
	await page.goto(PORTALS.dhl);
	const row = dhlShipment(page, gfuOrder, route);
	await reloadUntil(page, () => expect(row).toBeVisible(SHORT));
	return row;
}

// `status` as the picker shows it, e.g. 'In transit' or 'Staff shortage (+2 days)'
export async function setShipmentStatus(page: Page, gfuOrder: number | string, route: Route, status: string) {
	const row = await openDhlShipment(page, gfuOrder, route);
	await row.getByRole('combobox').selectOption({ label: status });
	const saved = status.replace(/ \(\+.*\)$/, '');
	await expect(page.getByRole('status')).toHaveText(new RegExp(`^DHL order \\d+ is now ${saved}\\.$`));
}

// --- PRINTZ (http://localhost:5277): Received → In Production → Ready for Pickup, or Delayed

// The rows of a customer order at PRINTZ: one per product. The first one has the status picker.
export const printzRows = (page: Page, orderId: number) => rowsWhere(page, 2, startsWith(String(orderId)));

export async function openPrintzOrder(page: Page, orderId: number) {
	await page.goto(PORTALS.printz);
	const row = printzRows(page, orderId).first();
	await reloadUntil(page, () => expect(row).toBeVisible(SHORT));
	return row;
}

export async function setPrintzStatus(page: Page, orderId: number, status: string) {
	const row = await openPrintzOrder(page, orderId);
	await row.getByRole('combobox').selectOption({ label: status });
	await expect(row.getByRole('cell').nth(5)).toContainText(status);
	await expect(page.getByRole('alert')).toHaveCount(0);
}

// --- Hong Kong (http://localhost:5278): Confirmed → Preparing → Ready for pickup, plus delays and exceptions

// Hong Kong's order for a purchase order of GIFTS-4-U
export async function openHongKongOrder(page: Page, purchaseOrderId: number) {
	await page.goto(PORTALS.hongKong);
	const row = rowsWhere(page, 2, exactly(`PO-${purchaseOrderId}`));
	await reloadUntil(page, () => expect(row).toBeVisible(SHORT));
	return row;
}

export async function setHongKongStatus(page: Page, purchaseOrderId: number, status: string) {
	const row = await openHongKongOrder(page, purchaseOrderId);
	await row.getByRole('combobox').selectOption({ label: status });
	await expect(row.getByRole('cell').nth(4)).toContainText(status);
	await expect(page.getByRole('alert')).toHaveCount(0);
}

export async function reportHongKongException(
	page: Page,
	purchaseOrderId: number,
	exception: { type: string; description: string; delayDays: number }
) {
	const row = await openHongKongOrder(page, purchaseOrderId);
	await row.getByRole('button', { name: 'Report exception' }).click();
	const form = page.getByRole('form', { name: /Report an exception/ });
	await form.getByLabel('Type').selectOption(exception.type);
	await form.getByLabel('Description').fill(exception.description);
	await form.getByLabel('Expected delay in days').fill(String(exception.delayDays));
	await form.getByRole('button', { name: 'Send exception' }).click();
	await expect(form).toBeHidden();
	await expect(row.getByRole('cell').nth(4)).toContainText(`+${exception.delayDays} days delay`);
}

// --- The whole way from the warehouse to the customer, for tests that need a delivered order

// The warehouse prepares the order, DHL brings it to PRINTZ, PRINTZ makes it and DHL delivers it to the customer
export async function makeAndDeliver(people: { warehouse: Page; dhl: Page; printz: Page }, orderId: number) {
	const { warehouse, dhl, printz } = people;
	for (const status of ['Picking', 'Packed', 'Ready for pickup']) await setWarehouseStatus(warehouse, orderId, status);
	await setShipmentStatus(dhl, orderId, 'warehouse → PRINTZ', 'In transit');
	await setShipmentStatus(dhl, orderId, 'warehouse → PRINTZ', 'Delivered');
	await setPrintzStatus(printz, orderId, 'In Production');
	await setPrintzStatus(printz, orderId, 'Ready for Pickup');
	await setShipmentStatus(dhl, orderId, 'PRINTZ → customer', 'In transit');
	await setShipmentStatus(dhl, orderId, 'PRINTZ → customer', 'Delivered');
}

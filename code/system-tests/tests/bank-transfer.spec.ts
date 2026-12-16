// Paying by bank transfer (US-007, US-014): the order waits at the webshop until its staff see the payment. A payment
// that is late adds 2 days; once it arrives the staff hand the order to the warehouse and PRINTZ, where a business's
// order is produced first. The staff log in with their own account, which only staff accounts can.
import { controlTowerTasks, openControlTowerTasks } from './support/controlTower.ts';
import { expect, test } from './support/fixtures.ts';
import { openPrintzOrder, openWarehouseOrder, warehouseStatusPicker } from './support/partners.ts';
import { PORTALS } from './support/urls.ts';
import {
	addPersonalisedProduct,
	changeStatusAsStaff,
	checkOut,
	daysAfter,
	expectMyOrderStatus,
	expectedDeliveryOf,
	logInAsStaff,
	openMyOrder,
	register
} from './support/webshop.ts';

test('an order paid by bank transfer waits until the webshop’s staff see the payment', async ({
	customer,
	webshopStaff,
	warehouse,
	printz,
	controlTower
}) => {
	const order = await test.step('a business orders personalised mugs, paid by bank transfer', async () => {
		const me = await register(customer, 'Business');
		await addPersonalisedProduct(customer, {
			product: 'mug',
			size: 'Large',
			colour: 'Black',
			text: 'Partner day 2027',
			textColour: 'White',
			quantity: 10
		});
		const placed = await checkOut(customer, me, 'Bank transfer');
		await expect(customer.getByText('We’ll start making your gifts as soon as your bank transfer arrives.')).toBeVisible();
		await expectMyOrderStatus(customer, placed.id, 'Placed');
		return placed;
	});

	await test.step('the warehouse doesn’t get the order before it is paid', async () => {
		await warehouse.goto(PORTALS.warehouse);
		await expect(warehouse.locator('tbody tr').first()).toBeVisible();
		await expect(warehouseStatusPicker(warehouse, order.id)).toHaveCount(0);
	});

	const before = await expectedDeliveryOf(customer, order.id);

	await test.step('the staff log in and mark the payment as late, which adds 2 days', async () => {
		await logInAsStaff(webshopStaff);
		await expect(webshopStaff.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
		const message = await changeStatusAsStaff(webshopStaff, order.id, 'Payment delayed');
		await expect(message).toContainText('Its expected delivery moved to');
		await expect(message).toContainText(daysAfter(before, 2));
		await openMyOrder(customer, order.id);
		await expect(customer.getByText('This adds 2 days to the delivery.')).toBeVisible();
		await openControlTowerTasks(controlTower);
		await expect(controlTowerTasks(controlTower, order.id, 'Webshop reported a delay of 2 days')).toHaveCount(1);
	});

	await test.step('the payment arrives: the staff mark the order processed, which hands it to the warehouse and PRINTZ', async () => {
		const message = await changeStatusAsStaff(webshopStaff, order.id, 'Processed');
		await expect(message).toContainText('It was handed over to the warehouse and PRINTZ.');
		const atWarehouse = await openWarehouseOrder(warehouse, order.id);
		await expect(atWarehouse.getByRole('cell').nth(4)).toHaveText('Received');
		const atPrintz = await openPrintzOrder(printz, order.id);
		await expect(atPrintz).toContainText('B2B · produced first');
		await expect(atPrintz).toContainText('“Partner day 2027”');
		await expectMyOrderStatus(customer, order.id, 'Processed');
	});
});

test('an account that isn’t a staff account can’t log in as staff', async ({ webshopStaff }) => {
	// A seeded auth-service account with the role USER
	await logInAsStaff(webshopStaff, 'student@example.com');
	await expect(webshopStaff.getByRole('alert')).toHaveText('This account is not a staff account');
	await webshopStaff.goto(`${PORTALS.webshop}/staff`);
	await expect(webshopStaff.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

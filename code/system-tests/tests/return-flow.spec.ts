// The return flow (#247; FR28): a customer returns a delivered order in the webshop, and the Control Tower gets a task
// to arrange it, saying why and what comes back
import { controlTowerTasks, openControlTowerTasks } from './support/controlTower.ts';
import { expect, test } from './support/fixtures.ts';
import { makeAndDeliver } from './support/partners.ts';
import { addPersonalisedProduct, checkOut, expectMyOrderStatus, register, requestReturn } from './support/webshop.ts';

test('a customer returns damaged shirts, and the Control Tower gets a task to arrange the return', async ({
	customer,
	warehouse,
	dhl,
	printz,
	controlTower
}) => {
	const order = await test.step('the customer orders two personalised shirts, paid by Wero', async () => {
		const me = await register(customer);
		await addPersonalisedProduct(customer, {
			product: 'shirt',
			size: 'Medium',
			colour: 'Black',
			text: 'Team kick-off 2027',
			textColour: 'White',
			quantity: 2
		});
		return checkOut(customer, me, 'Wero');
	});

	await test.step('the shirts are made and delivered', async () => {
		await makeAndDeliver({ warehouse, dhl, printz }, order.id);
		await expectMyOrderStatus(customer, order.id, 'Delivered');
	});

	await test.step('the customer returns them, as the print is smudged', async () => {
		await requestReturn(customer, order.id, 'Damaged', 'The print is smudged');
		await expect(customer.getByText(`#${order.id} · Damaged`)).toBeVisible();
		await expect(customer.getByText('Return requested', { exact: true })).toBeVisible();
		await expectMyOrderStatus(customer, order.id, 'Return requested');
	});

	await test.step('the Control Tower has one task to arrange the return, with why and what comes back', async () => {
		await openControlTowerTasks(controlTower);
		const task = controlTowerTasks(controlTower, order.id, 'The customer requested a return');
		await expect(task).toHaveCount(1);
		await expect(task).toContainText('Damaged: The print is smudged (returns 2 of 2 × 03-M-B-00)');
	});
});

// The exception flows (#246; US-019, US-020, US-025 – US-027, FR21): an organisation reports a delay in its own portal.
// The Control Tower moves the order's expected delivery and gives its staff a task, and the customer sees the new date
// and why in the webshop.
import { controlTowerTasks, openControlTowerTasks } from './support/controlTower.ts';
import { expect, test } from './support/fixtures.ts';
import { PORTALS } from './support/urls.ts';
import { openHongKongOrder, purchaseOrderFor, reportHongKongException, setShipmentStatus, setWarehouseStatus } from './support/partners.ts';
import {
	addPersonalisedProduct,
	checkOut,
	daysAfter,
	expectedDeliveryOf,
	myOrderRow,
	openMyOrder,
	register
} from './support/webshop.ts';

test('Hong Kong’s exception on the restock delays the customer’s order', async ({ customer, warehouse, hongKong, controlTower }) => {
	const order = await test.step('the customer orders more blue cushions than the warehouse has, so they are reordered', async () => {
		const me = await register(customer);
		await addPersonalisedProduct(customer, {
			product: 'cushion',
			size: 'Medium',
			colour: 'Blue',
			text: 'Home sweet home',
			textColour: 'White',
			quantity: 5000
		});
		return checkOut(customer, me, 'Credit card');
	});
	const purchaseOrder = await purchaseOrderFor(warehouse, order.id);
	const before = await expectedDeliveryOf(customer, order.id);

	await test.step('Hong Kong reports a fire in the factory, 5 days of delay', async () => {
		await reportHongKongException(hongKong, purchaseOrder, { type: 'Incident', description: 'Fire in the factory', delayDays: 5 });
		await expect(await openHongKongOrder(hongKong, purchaseOrder)).toContainText('+5 days delay');
	});

	await test.step('the Control Tower shows the exception, and has a task to contact the customer', async () => {
		await controlTower.goto(`${PORTALS.controlTower}/organisations/hong-kong`);
		await expect(controlTower.getByRole('row').filter({ hasText: `PO-${purchaseOrder}` })).toContainText('Fire in the factory');
		await openControlTowerTasks(controlTower);
		const task = controlTowerTasks(controlTower, order.id, 'Hong Kong reported a delay of 5 days');
		await expect(task).toContainText(`on PO-${purchaseOrder} (Incident: Fire in the factory)`);
	});

	await test.step('the customer sees the order 5 days later, and why', async () => {
		await openMyOrder(customer, order.id);
		await expect(customer.getByText('Our supplier in Hong Kong reported a delay of 5 days (Incident: Fire in the factory)')).toBeVisible();
		await expect(customer.getByText(/^Expected delivery: /)).toContainText(daysAfter(before, 5));
		await customer.goto(`${PORTALS.webshop}/orders`);
		await expect(myOrderRow(customer, order.id)).toContainText('Delayed 5 days');
	});
});

test('a DHL delay on the way to PRINTZ delays the customer’s order', async ({ customer, warehouse, dhl, controlTower }) => {
	const order = await test.step('the customer orders a personalised teddy bear, and the warehouse sends it to PRINTZ', async () => {
		const me = await register(customer);
		await addPersonalisedProduct(customer, {
			product: 'teddy-bear',
			size: 'Small',
			colour: 'Pink',
			text: 'Get well soon',
			textColour: 'White',
			quantity: 1
		});
		const placed = await checkOut(customer, me, 'Credit card');
		for (const status of ['Picking', 'Packed', 'Ready for pickup']) await setWarehouseStatus(warehouse, placed.id, status);
		return placed;
	});
	const before = await expectedDeliveryOf(customer, order.id);

	await test.step('DHL reports a staff shortage, 2 days of delay', async () => {
		await setShipmentStatus(dhl, order.id, 'warehouse → PRINTZ', 'Staff shortage (+2 days)');
	});

	await test.step('the Control Tower has a task to contact the customer', async () => {
		await openControlTowerTasks(controlTower);
		await expect(controlTowerTasks(controlTower, order.id, 'DHL reported a delay of 2 days (staff shortage)')).toHaveCount(1);
	});

	await test.step('the customer sees the order 2 days later, and why', async () => {
		await openMyOrder(customer, order.id);
		await expect(customer.getByText('DHL reported a delay of 2 days (staff shortage)')).toBeVisible();
		await expect(customer.getByText(/^Expected delivery: /)).toContainText(daysAfter(before, 2));
	});
});

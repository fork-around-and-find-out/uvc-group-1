// The basic order flow (#244; US-004, US-033, US-038 – US-041, FR25): a customer orders a personalised mug and pays by
// card. The warehouse, DHL and PRINTZ each do their part in their own portal, until DHL delivers the mug and the customer
// confirms it arrived. The Control Tower follows the order all the way, as every service reports to it.
import { currentOwner, openControlTowerOrder, orderStatus } from './support/controlTower.ts';
import { expect, test } from './support/fixtures.ts';
import {
	openDhlShipment,
	openPrintzOrder,
	openWarehouseOrder,
	setPrintzStatus,
	setShipmentStatus,
	setWarehouseStatus
} from './support/partners.ts';
import { addPersonalisedProduct, checkOut, confirmReceipt, expectMyOrderStatus, register } from './support/webshop.ts';

test('a personalised mug goes from the webshop through the warehouse, DHL and PRINTZ to the customer', async ({
	customer,
	warehouse,
	dhl,
	printz,
	controlTower
}) => {
	const text = 'Happy holidays, Emma';

	const order = await test.step('the customer registers and orders a personalised mug, paid by credit card', async () => {
		const me = await register(customer);
		await addPersonalisedProduct(customer, { product: 'mug', size: 'Large', colour: 'White', text, textColour: 'Black', quantity: 1 });
		const placed = await checkOut(customer, me, 'Credit card');
		await expect(customer.getByText('Your payment arrived, so we’re starting on your gifts straight away.')).toBeVisible();
		await expectMyOrderStatus(customer, placed.id, 'Processed');
		return placed;
	});

	// The Control Tower stays open from here on, and shows every step without a reload
	const tracked = await test.step('the Control Tower shows that the warehouse has the order', async () => {
		const row = await openControlTowerOrder(controlTower, order.id);
		await expect(row).toContainText('02-L-W-00');
		await expect(currentOwner(row)).toHaveText('Warehouse');
		await expect(orderStatus(row)).toHaveText('Received');
		return row;
	});

	await test.step('the warehouse picks and packs the mug, which books DHL to take it to PRINTZ', async () => {
		const row = await openWarehouseOrder(warehouse, order.id);
		await expect(row.getByRole('cell').nth(1)).toHaveText('02-L-W-00');
		await setWarehouseStatus(warehouse, order.id, 'Picking');
		await expect(orderStatus(tracked)).toHaveText('Picking');
		await setWarehouseStatus(warehouse, order.id, 'Packed');
		await setWarehouseStatus(warehouse, order.id, 'Ready for pickup');
		await openDhlShipment(dhl, order.id, 'warehouse → PRINTZ');
	});

	await test.step('DHL brings the mug to PRINTZ, which then has the order', async () => {
		await setShipmentStatus(dhl, order.id, 'warehouse → PRINTZ', 'In transit');
		await expect(currentOwner(tracked)).toHaveText('DHL');
		await setShipmentStatus(dhl, order.id, 'warehouse → PRINTZ', 'Delivered');
		await expect(currentOwner(tracked)).toHaveText('PRINTZ');
	});

	await test.step('PRINTZ prints the customer’s text, and Ready for Pickup books DHL to the customer', async () => {
		const row = await openPrintzOrder(printz, order.id);
		await expect(row).toContainText(`“${text}”`);
		await expect(row).toContainText('Black text');
		await setPrintzStatus(printz, order.id, 'In Production');
		await setPrintzStatus(printz, order.id, 'Ready for Pickup');
		await openDhlShipment(dhl, order.id, 'PRINTZ → customer');
	});

	await test.step('DHL delivers the mug; the customer sees it on its way, then delivered', async () => {
		await setShipmentStatus(dhl, order.id, 'PRINTZ → customer', 'In transit');
		await expectMyOrderStatus(customer, order.id, 'In transit');
		await setShipmentStatus(dhl, order.id, 'PRINTZ → customer', 'Delivered');
		await expectMyOrderStatus(customer, order.id, 'Delivered');
		await expect(orderStatus(tracked)).toHaveText('Delivered');
	});

	await test.step('the customer confirms the mug arrived, which the Control Tower shows too', async () => {
		await confirmReceipt(customer, order.id);
		await expectMyOrderStatus(customer, order.id, 'Received');
		await expect(currentOwner(tracked)).toHaveText('Webshop');
		await expect(orderStatus(tracked)).toHaveText('Received');
	});
});

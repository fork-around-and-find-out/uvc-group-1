// The re-order flow (#245; US-003, US-015 – US-018, US-035, US-037): a business orders more shirts than the warehouse
// has. The warehouse reorders them from Hong Kong through the Control Tower; Hong Kong prepares the purchase order, DHL
// brings it to the warehouse, and once the warehouse confirms the reception, the waiting order goes on.
import { controlTowerTasks, openControlTowerTasks } from './support/controlTower.ts';
import { expect, test } from './support/fixtures.ts';
import {
	confirmReception,
	openDhlShipment,
	openHongKongOrder,
	openWarehouseOrder,
	purchaseOrderFor,
	setHongKongStatus,
	setShipmentStatus,
	warehouseStatusPicker
} from './support/partners.ts';
import { addPersonalisedProduct, goToCheckout, placeOrder, register } from './support/webshop.ts';

test('an order the warehouse has too few for waits for a restock from Hong Kong, then goes on', async ({
	customer,
	warehouse,
	hongKong,
	dhl,
	controlTower
}) => {
	const order = await test.step('a business orders more white shirts than the warehouse has, and sees it takes longer', async () => {
		const me = await register(customer, 'Business');
		// Far more than the warehouse has, also when the tests run again on the same deployment
		await addPersonalisedProduct(customer, {
			product: 'shirt',
			size: 'Medium',
			colour: 'White',
			text: 'Welcome to the team',
			textColour: 'Black',
			quantity: 5000
		});
		await goToCheckout(customer);
		await expect(customer.getByText(/in stock, so this includes 15 days restocking from our supplier in Hong Kong/)).toBeVisible();
		return placeOrder(customer, me, 'Credit card');
	});

	await test.step('the warehouse has the order, but can’t pick it before the stock is in', async () => {
		const row = await openWarehouseOrder(warehouse, order.id);
		await expect(row).toContainText('Waiting for stock');
		const picker = warehouseStatusPicker(warehouse, order.id);
		await expect(picker.getByRole('option', { name: 'Picking' })).toBeDisabled();
		await expect(picker.getByRole('option', { name: 'Delayed' })).toBeEnabled();
	});

	const purchaseOrder = await test.step('the warehouse reorders the shirts from Hong Kong, through the Control Tower', async () => {
		const id = await purchaseOrderFor(warehouse, order.id);
		await openControlTowerTasks(controlTower);
		await expect(controlTowerTasks(controlTower, order.id, 'Not enough stock')).toContainText(`× 03-M-W-00 short. PO-${id}`);
		const atHongKong = await openHongKongOrder(hongKong, id);
		await expect(atHongKong).toContainText('03-M-W-00');
		return id;
	});

	await test.step('Hong Kong prepares the purchase order; Ready for pickup books DHL', async () => {
		await setHongKongStatus(hongKong, purchaseOrder, 'Preparing');
		await setHongKongStatus(hongKong, purchaseOrder, 'Ready for pickup');
		await openDhlShipment(dhl, `PO-${purchaseOrder}`, 'Hong Kong → warehouse');
	});

	await test.step('DHL brings the shirts from Hong Kong to the warehouse', async () => {
		await setShipmentStatus(dhl, `PO-${purchaseOrder}`, 'Hong Kong → warehouse', 'In transit');
		const atHongKong = await openHongKongOrder(hongKong, purchaseOrder);
		await expect(atHongKong).toContainText('DHL: In transit');
		await setShipmentStatus(dhl, `PO-${purchaseOrder}`, 'Hong Kong → warehouse', 'Delivered');
	});

	await test.step('the warehouse confirms the reception, and the waiting order moves on to Picking', async () => {
		await confirmReception(warehouse, purchaseOrder);
		const row = await openWarehouseOrder(warehouse, order.id);
		await expect(row.getByRole('cell').nth(4)).toHaveText('Picking');
		// The restock task is done once the warehouse picks the order
		await expect(controlTowerTasks(controlTower, order.id, 'Not enough stock')).toHaveCount(0);
		const atHongKong = await openHongKongOrder(hongKong, purchaseOrder);
		await expect(atHongKong).toContainText('Received by GIFTS-4-U');
	});
});

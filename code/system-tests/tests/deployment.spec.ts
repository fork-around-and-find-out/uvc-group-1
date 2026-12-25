// The deployed application is complete: the gateway reaches every service, and every portal opens with the data of the
// services it shows, read through the gateway from the browser. This is what fails first when a service is missing
// from the deployment, a portal points at the wrong gateway, or the gateway refuses the portals' requests (CORS).
import { expect, test } from './support/fixtures.ts';
import { GATEWAY_URL, PORTALS } from './support/urls.ts';

// The prefix each service has on the gateway, which strips it: GET /dhl/health → dhl-service GET /health
const SERVICES = ['control-tower', 'hong-kong', 'warehouse', 'dhl', 'printz', 'webshop'];

test('the gateway reaches every service', async ({ request }) => {
	const gateway = await request.get(`${GATEWAY_URL}/health`);
	expect(gateway.ok()).toBe(true);
	for (const prefix of SERVICES) {
		const response = await request.get(`${GATEWAY_URL}/${prefix}/health`);
		expect(response.ok(), `GET /${prefix}/health`).toBe(true);
		expect((await response.json()).status, `GET /${prefix}/health`).toBe('ok');
	}
	// The auth-service keeps its /auth paths, so it is checked by logging in, with a seeded account
	const login = await request.post(`${GATEWAY_URL}/auth/login`, { data: { email: 'staff@example.com', password: 'supersecret1' } });
	expect(login.ok(), 'POST /auth/login').toBe(true);
	expect((await login.json()).user.role).toBe('STAFF');
});

test.describe('every portal opens with its data', () => {
	test('the webshop shows the products, with the stock the warehouse has', async ({ customer }) => {
		await customer.goto(PORTALS.webshop);
		await expect(customer.getByRole('heading', { name: 'Shop' })).toBeVisible();
		// A ready-made product of the webshop-service, with its stock from the warehouse-service
		const bestBoss = customer.getByRole('link', { name: /"Best Boss" mug/ });
		await expect(bestBoss).toBeVisible();
		await expect(bestBoss.getByText(/in stock|Out of stock/)).toBeVisible();
		await expect(customer.getByText('Stock unknown')).toHaveCount(0);
	});

	test('the warehouse shows its orders, with the webshop’s product names', async ({ warehouse }) => {
		await warehouse.goto(PORTALS.warehouse);
		await expect(warehouse.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
		await expect(warehouse.locator('tbody tr').first()).toBeVisible();
		await expect(warehouse.getByRole('cell', { name: 'Mug · Large · White' }).first()).toBeVisible();
		await expect(warehouse.getByText(/could not be reached/)).toHaveCount(0);
	});

	test('DHL shows its shipments', async ({ dhl }) => {
		await dhl.goto(PORTALS.dhl);
		await expect(dhl.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
		await expect(dhl.locator('tbody tr').first()).toBeVisible();
		await expect(dhl.getByText(/could not be reached/)).toHaveCount(0);
	});

	test('PRINTZ shows its production orders, with the webshop’s products', async ({ printz }) => {
		await printz.goto(PORTALS.printz);
		await expect(printz.getByRole('heading', { name: 'Orders sent to PRINTZ' })).toBeVisible();
		await expect(printz.locator('tbody tr').first()).toBeVisible();
		await expect(printz.getByText('Not found in the webshop')).toHaveCount(0);
		await expect(printz.getByText(/could not be reached/)).toHaveCount(0);
	});

	test('Hong Kong shows the purchase orders of GIFTS-4-U', async ({ hongKong }) => {
		await hongKong.goto(PORTALS.hongKong);
		await expect(hongKong.getByRole('heading', { name: 'Purchase orders from GIFTS-4-U' })).toBeVisible();
		await expect(hongKong.getByRole('cell', { name: /^PO-\d+$/ }).first()).toBeVisible();
		await expect(hongKong.getByText(/could not be reached/)).toHaveCount(0);
	});

	test('the Control Tower shows the orders, with the webshop’s customers', async ({ controlTower }) => {
		await controlTower.goto(`${PORTALS.controlTower}/orders`);
		await expect(controlTower.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
		// Seeded orders, with the customer's name from the webshop-service
		await expect(controlTower.getByRole('cell', { name: /^#\d+$/ }).first()).toBeVisible();
		await expect(controlTower.getByText(/Customer #\d+/)).toHaveCount(0);
		await expect(controlTower.getByRole('alert')).toHaveCount(0);
	});
});

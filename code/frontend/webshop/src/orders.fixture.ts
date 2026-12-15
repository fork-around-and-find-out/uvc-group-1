// For the tests: statuses, a customer and orders as the webshop-service returns them, from its seed
// (code/backend/webshop-service/prisma/seed.ts). The status ids are the seed's.
import type { Customer, Order, OrderStatus, OrderTracking } from '#lib/api.ts';
import { bySku } from './catalog.fixture.ts';

const status = (id: number, label: string, description: string, delay = 0): OrderStatus => ({ id, label, description, delay });

// In the order an order goes through them, as GET /order-statuses lists them
export const statuses: OrderStatus[] = [
	status(7, 'placed', 'The customer placed the order; the webshop is waiting for the payment'),
	status(8, 'payment delayed', 'The payment hasn’t arrived yet, so the order waits at the webshop', 2),
	status(3, 'processed', 'Order is being prepared and is not on its way to the customer yet'),
	status(2, 'in transit', 'Order has been shipped and is on its way to the customer'),
	status(1, 'delivered', 'Order has been delivered succesfully'),
	status(4, 'received', 'Customer confirmed that the order arrived complete and undamaged'),
	status(5, 'issue reported', 'Customer reported a problem with the order'),
	status(6, 'return requested', 'Customer requested a return of the order')
];

export const statusLabelled = (label: string) => statuses.find((s) => s.label === label)!;

export const customer: Customer = { id: 6, username: 'Emma', email: 'emma@example.com', phone: '+31612345678', type: 'B2C' };

// An order for Emma of two personalised mugs and a "Best Boss" mug (2 × €18.00 + €16.00 = €52.00), at the given status
export function orderAt(label: string, id = 12): Order {
	return {
		id,
		customerId: customer.id,
		customerType: customer.type,
		paymentMethod: 'bank-transfer',
		priceCents: 5200,
		estimatedDelivery: '2026-12-18T11:00:00.000Z',
		createdAt: '2026-12-11T09:30:00.000Z',
		updatedAt: '2026-12-12T10:00:00.000Z',
		status: statusLabelled(label),
		customer,
		orderParts: [
			{ id: 30, sku: '02-L-W-00', quantity: 2, product: bySku('02-L-W-00'), orderPartText: { color: 'pink', size: 'L', text: 'Best mum' } },
			{ id: 31, sku: '02-L-W-01', quantity: 1, product: bySku('02-L-W-01'), orderPartText: null }
		]
	};
}

// What the Control Tower knows about an order on its way: DHL had a road accident on it (+1 day), Hong Kong restocks
// one of its products 3 days later, and the webshop's own late payment (+2 days)
export const tracking: OrderTracking = {
	latest: { organization: 'DHL', status: 'road accident', changedAt: '2026-12-14T09:32:00.000Z' },
	delays: [
		{ organization: 'Webshop', days: 2, reason: 'payment delayed' },
		{ organization: 'DHL', days: 1, reason: 'stuck in customs' },
		{ organization: 'Hong Kong', days: 3, reason: null }
	]
};

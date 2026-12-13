// How the order pages show an order from the webshop-service
import { STATUS, hasStatus, type Order, type ReportedDelay } from './api.ts';
import { TIME_ZONE } from './delivery.ts';
import { paymentMethods } from './sampleData.ts';

// 'payment delayed' → 'Payment delayed'
export const statusText = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);

// '2026-12-11T14:27:17.524Z' → '11 Dec 2026', in CET like every date the webshop shows (NFR7)
export const formatDate = (iso: string) =>
	new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE }).format(new Date(iso));

// When something happened, with the time: '14 Dec 2026, 10:32 CET', in CET like every date the webshop shows (NFR7)
export const formatDateTime = (iso: string) =>
	new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: TIME_ZONE,
		timeZoneName: 'short'
	}).format(new Date(iso));

// Who did it, as the customer knows them: the Control Tower calls the webshop 'Webshop'
const ORGANIZATION_NAMES: Record<string, string> = {
	Webshop: 'GIFTS-4-U',
	Warehouse: 'Our warehouse',
	'Hong Kong': 'Our supplier in Hong Kong'
};
export const organizationText = (organization: string) => ORGANIZATION_NAMES[organization] ?? organization;

// A status as a service names it, readable: 'IN_TRANSIT' → 'In transit', 'Ready for Pickup' → 'Ready for pickup'
export const serviceStatusText = (status: string) => statusText(status.replaceAll('_', ' ').toLowerCase());

// The latest update the Control Tower has (US-042): 'DHL: Road accident'
export const latestUpdateText = ({ organization, status }: { organization: string; status: string }) =>
	`${organizationText(organization)}: ${serviceStatusText(status)}`;

// 'DHL reported a delay of 1 day (stuck in customs)'
export const delayText = ({ organization, days, reason }: ReportedDelay) =>
	`${organizationText(organization)} reported a delay of ${days} ${days === 1 ? 'day' : 'days'}${reason ? ` (${reason})` : ''}`;

// Until it is delivered an order has an expected delivery that matters, and can still be delayed
export const isOnItsWay = (order: Order) =>
	hasStatus(order, STATUS.placed, STATUS.paymentDelayed, STATUS.processed, STATUS.inTransit);

// All the days of delay reported on an order
export const delayDays = (order: Order) => (order.tracking?.delays ?? []).reduce((sum, { days }) => sum + days, 0);

// 'bank-transfer' → 'Bank transfer'
export const paymentMethodText = (value: string) => paymentMethods.find((method) => method.value === value)?.label ?? value;

// What the order holds, in one line: 'Mug, large, white × 2 and 1 more'
export function giftsText(order: Order) {
	const [first, ...others] = order.orderParts;
	if (!first) return 'No products yet';
	const name = `${first.product?.title ?? first.sku} × ${first.quantity}`;
	return others.length ? `${name} and ${others.length} more` : name;
}

// The progress bar on the order page: each step is done once the order reached it. The last one it reached is the
// current step, so the line to the step after it isn't coloured yet; a delivered order has no step left to go to.
// An order with an issue or a return was received, so every step is done.
const STEPS = [
	{ label: 'Ordered', reachedAt: [STATUS.placed, STATUS.paymentDelayed] },
	{ label: 'In production', reachedAt: [STATUS.processed] },
	{ label: 'Shipped', reachedAt: [STATUS.inTransit] },
	{ label: 'Delivered', reachedAt: [STATUS.delivered, STATUS.received, STATUS.issueReported, STATUS.returnRequested] }
];

export function progressOf(order: Order) {
	const reached = STEPS.findIndex((step) => hasStatus(order, ...step.reachedAt));
	return STEPS.map((step, index) => ({
		label: step.label,
		done: index <= reached,
		current: index === reached && index < STEPS.length - 1
	}));
}

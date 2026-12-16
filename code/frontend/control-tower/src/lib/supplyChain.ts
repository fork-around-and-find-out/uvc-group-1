// The supply chain overview on the Dashboard: how many orders are at each step, and what is wrong where.
// Worked out from what the Control Tower already loads: the orders and their current owner, DHL's shipments,
// PRINTZ's production orders, the warehouse's stock and the purchase orders to Hong Kong.
import type { ApiStockItem } from './api.ts';
import type { IconName } from './components/Icon.svelte';
import type { OrderView, ProductionOrderView, ShipmentView } from './controlTower.svelte.ts';
import { DHL_PROBLEMS, onTheWay, openExceptions, poNumber, stepOf, type PurchaseOrder } from './purchaseOrders.ts';
import { stockLevelStatus } from './stock.ts';

// The colour of a box or a problem: ok (green), warning (orange) or danger (red). The status says the same in words.
export type Tone = 'ok' | 'warning' | 'danger';

export interface Location {
	name: string;
	subtitle: string;
	orders: number;
	status: string;
	tone: Tone;
	icon: IconName;
	// The Control Tower page it opens
	href: string;
}

// A DHL route between two locations, with the shipments on the road
export interface Route {
	name: string;
	onTheRoad: number;
	inCustoms: number;
	href: string;
}

// Something that is wrong somewhere in the supply chain
export interface Problem {
	where: string;
	what: string;
	tone: Tone;
}

export interface SupplyChain {
	customers: Location;
	webshop: Location;
	warehouse: Location;
	printz: Location;
	delivered: Location;
	noveltyGoods: Location;
	toPrintz: Route;
	toCustomers: Route;
	fromHongKong: Route;
	problems: Problem[];
}

export interface SupplyChainData {
	orders: OrderView[];
	shipments: ShipmentView[];
	productionOrders: ProductionOrderView[];
	stock: ApiStockItem[];
	purchaseOrders: PurchaseOrder[];
}

// 1 → "1 product", 3 → "3 products"
const count = (n: number, word: string) => (n === 1 ? `1 ${word}` : `${n} ${word}s`);

// The DHL page, showing only the shipments on this route
const dhlPage = (route: string) => `/organisations/dhl?route=${encodeURIComponent(route)}`;

export function supplyChainOf({ orders, shipments, productionOrders, stock, purchaseOrders }: SupplyChainData): SupplyChain {
	// The orders that aren't delivered yet, at the organisation that has them now
	const open = orders.filter((order) => !order.delivered);
	const ordersAt = (owner: string) => open.filter((order) => order.ownerName === owner).length;

	// DHL's shipments on a route that haven't arrived yet
	const onTheRoad = (route: string) => shipments.filter((shipment) => shipment.route === route && shipment.status !== 'Delivered');
	const fromHongKong = onTheRoad('Hong Kong → Warehouse');

	const outOfStock = stock.filter((item) => stockLevelStatus(item) === 'Out of stock').length;
	const lowStock = stock.filter((item) => stockLevelStatus(item) === 'Low stock').length;
	const delayed = productionOrders.filter((order) => order.status === 'Delayed').length;
	// The purchase orders Hong Kong still has: being prepared, or ready for DHL to pick up
	const atHongKong = onTheWay(purchaseOrders).filter((po) => stepOf(po) < 2);
	const withProblem = purchaseOrders.filter((po) => openExceptions(po).length > 0);
	const heldUp = shipments.filter((shipment) => DHL_PROBLEMS.includes(shipment.status));

	// The status of each box
	let warehouse = { status: 'OK', tone: 'ok' as Tone };
	if (lowStock > 0) warehouse = { status: 'Low stock', tone: 'warning' };
	if (outOfStock > 0) warehouse = { status: 'Out of stock', tone: 'danger' };
	const printz = delayed > 0 ? { status: 'Delayed', tone: 'warning' as Tone } : { status: 'OK', tone: 'ok' as Tone };
	const hongKong = withProblem.length > 0 ? { status: 'Problem', tone: 'danger' as Tone } : { status: 'OK', tone: 'ok' as Tone };

	// What is wrong, one line each
	const problems: Problem[] = [];
	if (outOfStock > 0) problems.push({ where: 'Warehouse', what: `${count(outOfStock, 'product')} out of stock`, tone: 'danger' });
	if (lowStock > 0) problems.push({ where: 'Warehouse', what: `${count(lowStock, 'product')} below the re-order threshold`, tone: 'warning' });
	if (delayed > 0) problems.push({ where: 'PRINTZ', what: `${count(delayed, 'production order')} delayed`, tone: 'warning' });
	for (const po of withProblem) {
		const exceptions = openExceptions(po);
		problems.push({ where: 'Novelty Goods', what: `${po.sku} · ${exceptions[exceptions.length - 1].type.toLowerCase()}`, tone: 'danger' });
	}
	for (const shipment of heldUp) {
		const number = shipment.international ? poNumber({ id: shipment.orderId }) : `Order #${shipment.orderId}`;
		problems.push({ where: shipment.international ? 'DHL Int.' : 'DHL NL', what: `${number} · ${shipment.status}`, tone: 'danger' });
	}

	return {
		customers: { name: 'Customers', subtitle: 'B2C and B2B', orders: orders.length, status: 'OK', tone: 'ok', icon: 'home', href: '/orders' },
		webshop: { name: 'Webshop', subtitle: 'gifts4u.nl', orders: ordersAt('Webshop'), status: 'OK', tone: 'ok', icon: 'cart', href: '/orders?status=Created' },
		warehouse: { name: 'Warehouse', subtitle: 'Gifts4U, Middelburg', orders: ordersAt('Warehouse'), ...warehouse, icon: 'warehouse', href: '/stock' },
		printz: { name: 'PRINTZ', subtitle: 'Print shop, Middelburg', orders: ordersAt('PRINTZ'), ...printz, icon: 'printer', href: '/organisations/printz' },
		delivered: {
			name: 'Delivered',
			subtitle: 'To customers',
			orders: orders.length - open.length,
			status: 'OK',
			tone: 'ok',
			icon: 'packageCheck',
			href: '/orders?status=Delivered'
		},
		noveltyGoods: {
			name: 'Novelty Goods',
			subtitle: 'Supplier, Hong Kong',
			orders: atHongKong.length,
			...hongKong,
			icon: 'organisations',
			href: '/organisations/hong-kong'
		},
		toPrintz: { name: 'DHL NL', onTheRoad: onTheRoad('Warehouse → PRINTZ').length, inCustoms: 0, href: dhlPage('Warehouse → PRINTZ') },
		toCustomers: { name: 'DHL NL', onTheRoad: onTheRoad('PRINTZ → Customer').length, inCustoms: 0, href: dhlPage('PRINTZ → Customer') },
		fromHongKong: {
			name: 'DHL Int.',
			onTheRoad: fromHongKong.length,
			inCustoms: fromHongKong.filter((shipment) => shipment.status === 'Stuck in customs').length,
			href: dhlPage('Hong Kong → Warehouse')
		},
		problems
	};
}

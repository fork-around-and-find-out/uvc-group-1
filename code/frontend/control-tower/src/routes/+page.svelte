<script lang="ts">
	import AlertPopup from '#lib/components/AlertPopup.svelte';
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import DeadStock from '#lib/components/DeadStock.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { refreshPurchaseOrders } from '#lib/purchaseOrders.ts';
	import Pill from '#lib/components/Pill.svelte';
	import SalesTrends from '#lib/components/SalesTrends.svelte';
	import ShipmentTracker from '#lib/components/ShipmentTracker.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import SupplyChainOverview from '#lib/components/SupplyChainOverview.svelte';
	import type { ApiStockItem } from '#lib/api.ts';
	import { controlTower, formatDay, formatDayAndTime, type TaskView } from '#lib/controlTower.svelte.ts';
	import { delayAlerts } from '#lib/delays.ts';
	import { latePurchaseOrders, poNumber, RECEIVED, statusOf } from '#lib/purchaseOrders.ts';
	import { lowStock, stockLevelStatus, stockShare } from '#lib/stock.ts';
	import type { PageProps } from './$types';

	// Purchase orders to Hong Kong, from the control-tower-service: the late ones are shown here (US-017).
	// Sales trends from the webshop service (US-031)
	let { data }: PageProps = $props();
	let latePOs = $derived(latePurchaseOrders(data.purchaseOrders));
	$effect(refreshPurchaseOrders);

	let orders = $derived(controlTower.orders);
	let tasks = $derived(controlTower.tasks);
	let openOrders = $derived(orders.filter((order) => !order.delivered));
	let lateCount = $derived(orders.filter((order) => order.daysLate > 0).length);
	let deliveredCount = $derived(orders.length - openOrders.length);

	// One bar per status, the biggest first, and the projected late orders last
	const tones = ['primary', 'primary-light', 'primary-lighter'];
	let ordersByStatus = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const order of openOrders) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
		const rows = [...counts]
			.sort((a, b) => b[1] - a[1])
			.map(([label, count], i) => ({ label, count, tone: tones[Math.min(i, tones.length - 1)] }));
		return [...rows, { label: 'Projected late', count: lateCount, tone: 'warning' }];
	});
	let biggest = $derived(Math.max(1, ...ordersByStatus.map((row) => row.count)));

	let selected = $state<string | null>(null);
	let selectedOrders = $derived(
		selected === 'Projected late'
			? openOrders.filter((order) => order.daysLate > 0)
			: openOrders.filter((order) => order.status === selected)
	);

	// The warehouse's products that need restocking; the card shows the emptiest ones, the Stock page has them all
	let lowItems = $derived(lowStock(controlTower.stock));
	let stockWatch = $derived(lowItems.slice(0, 4));
	const stockTone = { OK: 'ok', 'Low stock': 'warning', 'Out of stock': 'danger' };

	// The warehouse only knows SKUs; the sales trends have the name of every product in the webshop
	const productName = (sku: string) => data.salesTrends.trends?.products.find((product) => product.sku === sku)?.title;

	// The bar shows the stock against the threshold; a sliver stays visible when it is empty
	const stockFill = (item: ApiStockItem) => Math.max(stockShare(item) * 100, 2);

	// What the line under the bar says, with the purchase order that restocks it, if there is one
	function stockNote(item: ApiStockItem) {
		const note = stockLevelStatus(item) === 'Out of stock' ? 'Out of stock' : 'Below threshold';
		const po = data.purchaseOrders.find((order) => order.sku === item.sku && order.status !== RECEIVED);
		return po ? `${note} · ${poNumber(po)} ordered` : note;
	}

	// One alert for all of them. Its id has their SKUs, so a closed alert comes back when another product runs low
	let stockAlerts = $derived.by(() => {
		if (lowItems.length === 0) return [];
		const skus = lowItems.map((item) => item.sku);
		const products = skus.length === 1 ? '1 product is' : `${skus.length} products are`;
		return [
			{
				id: `low-stock-${[...skus].sort().join()}`,
				title: 'Stock running low',
				message: `${products} out of stock or below the re-order threshold: ${skus.join(', ')}.`,
				tone: lowItems.some((item) => item.quantity === 0) ? 'danger' : 'warning',
				link: { href: '/stock', label: 'View stock →' }
			}
		];
	});

	// The delay alert first (US-026), then the stock
	let alerts = $derived([...delayAlerts(controlTower.delays, orders), ...stockAlerts]);

	// Tasks of projected late orders and of business customers come first in the list, so they are the urgent ones
	const urgency = (task: TaskView) => (task.orderLate || task.customer?.type === 'B2B' ? 'High' : 'Medium');
	let attention = $derived(tasks.slice(0, 4));
	// Only the first urgent task gets the filled button, so there is one clear next step
	let firstUrgent = $derived(attention.find((task) => urgency(task) === 'High')?.id);
</script>

<AlertPopup {alerts} />
<PageHeader title="Dashboard" subtitle="Your supply chain at a glance" />

<div class="grid-4">
	<StatCard label="Open orders" value={openOrders.length} hint="Across all partners" icon="orders" />
	<StatCard label="Projected late" value={lateCount} hint="Past the 5-day deadline" tone="warning" icon="clock" />
	<StatCard label="Delivered" value={deliveredCount} hint="Completed orders" tone="ok" icon="checkCircle" />
	<StatCard label="Open tasks" value={tasks.length} hint="B2B prioritised" icon="tasks" />
</div>

<SupplyChainOverview purchaseOrders={data.purchaseOrders} />

<ShipmentTracker purchaseOrders={data.purchaseOrders} products={data.salesTrends.trends?.products ?? []} />

<div class="grid-2">
	<Card title="Needs your attention" link={{ href: '/tasks', label: `View all ${tasks.length} →` }}>
		<div class="attention">
			{#each attention as task (task.id)}
				<div class="attention-row">
					<Pill text={urgency(task)} />
					<div class="attention-text">
						<span class="attention-title">{task.description}</span>
						<span class="sub">
							Order #{task.orderId} · {task.customer?.name ?? task.ownerName}{task.customer ? ` · ${task.customer.type}` : ''}
							{#if task.customer}<ContactLinks customer={task.customer} />{/if}
						</span>
					</div>
					<a
						class={task.id === firstUrgent ? 'btn btn-primary' : 'btn'}
						href={task.partner ? `/organisations/${task.partner}` : '/tasks'}
					>
						{task.action}
					</a>
				</div>
			{:else}
				<p class="sub">No open tasks.</p>
			{/each}
		</div>
	</Card>

	<Card title="Stock watch" link={{ href: '/stock', label: 'View stock →' }}>
		<div class="stock-watch">
			{#each stockWatch as item (item.sku)}
				{@const tone = stockTone[stockLevelStatus(item)]}
				{@const name = productName(item.sku)}
				<div class="stock-item">
					<div class="stock-line">
						<span>{#if name}{name} <span class="muted">{item.sku}</span>{:else}{item.sku}{/if}</span>
						<span class="stock-count {tone}">
							{item.quantity.toLocaleString('en-GB')} / {item.threshold.toLocaleString('en-GB')}
						</span>
					</div>
					<div
						class="meter"
						role="img"
						aria-label="{name ?? item.sku}: {item.quantity} in stock, threshold {item.threshold}"
					>
						<span class={tone} style:width="{stockFill(item)}%"></span>
					</div>
					<span class="stock-note {tone}">{stockNote(item)}</span>
				</div>
			{:else}
				<p class="sub">
					{controlTower.stockFailed
						? 'The stock could not be loaded.'
						: 'No product is out of stock or below its re-order threshold.'}
				</p>
			{/each}
		</div>
	</Card>
</div>

<div class="grid-2">
	<Card title="Orders by status" meta="{openOrders.length} open orders">
		<div class="card-body">
			{#each ordersByStatus as row (row.label)}
				<button
					class="bar-row"
					aria-expanded={selected === row.label}
					onclick={() => (selected = selected === row.label ? null : row.label)}
				>
					<span>{row.label}</span>
					<div class="bar" role="img" aria-label="{row.label}: {row.count} orders">
						<span class={row.tone} style:width="{Math.max((row.count / biggest) * 100, 3)}%"></span>
					</div>
					<span class="bar-count">{row.count}</span>
				</button>
			{/each}
			{#if selected}
				<table>
					<thead><tr><th>Order</th><th>Current owner</th></tr></thead>
					<tbody>
						{#each selectedOrders as order (order.id)}
							<tr><td>#{order.id}</td><td>{order.ownerName}</td></tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
	</Card>

	<Card title="Recent updates" meta="Latest status changes · CET">
		<div class="card-body">
			{#each controlTower.updates.slice(0, 4) as update (update.id)}
				<div class="update">
					<span class="update-time">{formatDayAndTime(update.changedAt)}</span>
					<div>
						<div class="update-title">Order #{update.orderId} moved to {update.newStatus.toLowerCase()}</div>
						<span class="sub">{update.authorName}{update.lastStatus ? ` · was ${update.lastStatus.toLowerCase()}` : ''}</span>
					</div>
				</div>
			{:else}
				<p class="sub">No updates yet.</p>
			{/each}
		</div>
	</Card>
</div>

<div class="section">
	<Card title="Late purchase orders" link={{ href: '/organisations/hong-kong', label: 'View Hong Kong →' }}>
		<div class="card-body">
			{#if data.error}
				<p class="sub" role="alert">Could not load the purchase orders. {data.error}</p>
			{:else}
				{#each latePOs as po (po.id)}
					<div class="list-row">
						<div>
							{poNumber(po)} · {po.sku}
							<span class="sub">{po.quantity} pieces · {statusOf(po)}</span>
						</div>
						<span class="sub">Expected {po.expectedArrival ? formatDay(po.expectedArrival) : '–'}</span>
						<Pill text="Late" />
					</div>
				{:else}
					<p class="sub">No late purchase orders.</p>
				{/each}
			{/if}
		</div>
	</Card>
</div>

<div class="section">
	<SalesTrends result={data.salesTrends} />
</div>

<div class="section">
	<DeadStock stock={controlTower.stock} stockFailed={controlTower.stockFailed} sales={data.salesTrends} />
</div>

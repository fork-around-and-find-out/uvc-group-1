<script lang="ts">
	import AlertPopup from '#lib/components/AlertPopup.svelte';
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import { controlTower, formatDay, formatDayAndTime, loadControlTower } from '#lib/controlTower.svelte.ts';
	import { latePurchaseOrders, poNumber, statusOf } from '#lib/purchaseOrders.ts';
	// The stock belongs to the warehouse, which isn't connected yet: stock watch and the alert are still sample data
	import { alerts, stock, stockStatus } from '#lib/sampleData.ts';
	import type { PageProps } from './$types';

	// Purchase orders to Hong Kong, from the control-tower-service: the late ones are shown here (US-017)
	let { data }: PageProps = $props();
	let latePOs = $derived(latePurchaseOrders(data.purchaseOrders));

	let orders = $derived(controlTower.orders);
	let tasks = $derived(controlTower.tasks);
	let openOrders = $derived(orders.filter((order) => order.status !== 'Delivered'));
	let lateCount = $derived(orders.filter((order) => order.daysLate > 0).length);
	let deliveredCount = $derived(orders.length - openOrders.length);

	// One bar per status, the biggest first, and the late orders last
	const tones = ['primary', 'primary-light', 'primary-lighter'];
	let ordersByStatus = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const order of openOrders) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
		const rows = [...counts]
			.sort((a, b) => b[1] - a[1])
			.map(([label, count], i) => ({ label, count, tone: tones[Math.min(i, tones.length - 1)] }));
		return [...rows, { label: 'Late', count: lateCount, tone: 'danger' }];
	});
	let biggest = $derived(Math.max(1, ...ordersByStatus.map((row) => row.count)));

	let selected = $state<string | null>(null);
	let selectedOrders = $derived(
		selected === 'Late'
			? openOrders.filter((order) => order.daysLate > 0)
			: openOrders.filter((order) => order.status === selected)
	);

	$effect(() => {
		const timer = setInterval(() => loadControlTower(), 5000);
		return () => clearInterval(timer);
	});

	const watchedSkus = ['02 L W', '03 M P', '06 M W'];
	const stockWatch = stock.filter((item) => watchedSkus.includes(item.sku));
	const pillTone = { OK: 'ok', 'Low stock': 'warning', 'Out of stock': 'danger' };
</script>

<AlertPopup {alerts} />
<PageHeader title="Dashboard" subtitle="Your supply chain at a glance." />

<div class="grid-4">
	<StatCard label="Open orders" value={openOrders.length} hint="Across all partners" />
	<StatCard label="Late" value={lateCount} hint="Orders need attention" tone="danger" />
	<StatCard label="Delivered" value={deliveredCount} hint="Completed orders" />
	<StatCard label="Open tasks" value={tasks.length} hint="B2B prioritised" />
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

	<Card title="Stock watch" link={{ href: '/stock', label: 'View stock →' }}>
		<div class="card-body">
			{#each stockWatch as item (item.sku)}
				<div class="list-row">
					<div>
						{item.product}
						<span class="sub">{item.sku} · Threshold {item.reorderAt}</span>
					</div>
					<span class="pill {pillTone[stockStatus(item)]}">{item.available} available</span>
				</div>
			{/each}
		</div>
	</Card>
</div>

<div class="grid-2">
	<Card title="Open tasks" link={{ href: '/tasks', label: `View all ${tasks.length} →` }}>
		<div class="card-body">
			{#each tasks.slice(0, 4) as task (task.id)}
				<div class="list-row">
					<span>{task.description}</span>
					<span class="sub">
						Order #{task.orderId} · {task.customer?.name ?? task.ownerName}
						{#if task.customer}<ContactLinks customer={task.customer} />{/if}
					</span>
					<Pill text={task.orderLate ? 'Late' : task.action} />
					<a href="/tasks">Review →</a>
				</div>
			{:else}
				<p class="sub">No open tasks.</p>
			{/each}
		</div>
	</Card>

	<Card title="Recent updates" meta="Latest status changes · CET">
		<div class="card-body">
			{#each controlTower.updates.slice(0, 4) as update (update.id)}
				<div class="update">
					<span class="update-time">{formatDayAndTime(update.changedAt)}</span>
					<div>
						<div class="update-title">Order #{update.orderId} moved to {update.newStatus.toLowerCase()}</div>
						<span class="sub">{update.authorName} · was {update.lastStatus.toLowerCase()}</span>
					</div>
				</div>
			{:else}
				<p class="sub">No updates yet.</p>
			{/each}
		</div>
	</Card>
</div>

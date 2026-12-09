<script lang="ts">
	import AlertPopup from '#lib/components/AlertPopup.svelte';
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import { alerts, formatDate, openOrderCount, ordersByStatus, stock, stockStatus, updates } from '#lib/sampleData.ts';
	import { tasks } from '#lib/tasks.svelte.ts';
	import { arrivalDay, latePurchaseOrders, poNumber } from '#lib/purchaseOrders.ts';
	import type { PageProps } from './$types';

	// Purchase orders from the Hong Kong service: the late ones are shown here (US-017)
	let { data }: PageProps = $props();
	let latePOs = $derived(latePurchaseOrders(data.purchaseOrders));

	const biggest = Math.max(...ordersByStatus.map((row) => row.count));
	const countOf = (label: string) => ordersByStatus.find((row) => row.label === label)?.count ?? 0;

	const watchedSkus = ['02 L W', '03 M P', '06 M W'];
	const stockWatch = stock.filter((item) => watchedSkus.includes(item.sku));
	const pillTone = { OK: 'ok', 'Low stock': 'warning', 'Out of stock': 'danger' };
</script>

<AlertPopup {alerts} />
<PageHeader title="Dashboard" subtitle="Your supply chain at a glance." />

<div class="grid-4">
	<StatCard label="Open orders" value={openOrderCount} hint="Across all partners" />
	<StatCard label="Late" value={countOf('Late')} hint="Orders need attention" tone="danger" />
	<StatCard label="In customs" value={countOf('In customs')} hint="Awaiting clearance" tone="warning" />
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
							<span class="sub">{po.quantity} pieces · {po.status.label}</span>
						</div>
						<span class="sub">Expected {formatDate(arrivalDay(po))}</span>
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
	<Card title="Orders by status" meta="{openOrderCount} open orders">
		<div class="card-body">
			{#each ordersByStatus as row (row.label)}
				<div class="bar-row">
					<span>{row.label}</span>
					<div class="bar" role="img" aria-label="{row.label}: {row.count} orders">
						<span class={row.tone} style:width="{Math.max((row.count / biggest) * 100, 3)}%"></span>
					</div>
					<span class="bar-count">{row.count}</span>
				</div>
			{/each}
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
					<span>{task.title}</span>
					<span class="sub">
						{task.orderId} · {task.customer.name}
						<ContactLinks customer={task.customer} />
					</span>
					<Pill text={task.urgency} />
					<a href="/tasks">Review →</a>
				</div>
			{/each}
		</div>
	</Card>

	<Card title="Recent updates" meta="Today · CET">
		<div class="card-body">
			{#each updates as update (update.time)}
				<div class="update">
					<span class="update-time">{update.time}</span>
					<div>
						<div class="update-title">{update.title}</div>
						<span class="sub">{update.detail}</span>
					</div>
				</div>
			{/each}
		</div>
	</Card>
</div>

<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { changeStatus } from '#lib/api.ts';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { canHaveStatus, formatLoadedAt, ordersWithStatus, type Order } from '#lib/warehouse.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('All');
	let visible = $derived(ordersWithStatus(data.orders, filter));

	// One chip per status, with the number of orders in it
	let options = $derived(
		['All', ...data.statuses.map((status) => status.label)].map((status) => ({
			value: status,
			label: `${status} · ${ordersWithStatus(data.orders, status).length}`
		}))
	);

	// The numbers in the tiles above the table
	let kpis = $derived([
		{ label: 'Orders', value: data.orders.length, note: 'products to prepare or shipped', tone: 'accent' },
		{
			label: 'Need stock',
			value: data.orders.filter((order) => !order.inStock).length,
			note: 'waiting for a restock from Hong Kong',
			tone: 'danger'
		},
		{
			label: 'Delayed',
			value: data.orders.filter((order) => order.delayDays > 0).length,
			note: 'with a reported delay',
			tone: 'warning'
		},
		{
			label: 'Ready for pickup',
			value: ordersWithStatus(data.orders, 'Ready for pickup').length,
			note: 'waiting for DHL',
			tone: 'ok'
		}
	]);

	// Shown when a status could not be saved
	let saveError = $state('');

	async function saveStatus(order: Order, statusId: number) {
		try {
			await changeStatus(order.id, statusId);
			saveError = '';
		} catch {
			saveError = `The status of order ${order.id} could not be saved. Try again.`;
		}
		// Load the orders again, so the page shows what the backend has now
		await invalidateAll();
	}
</script>

<header class="page-head">
	<div>
		<span class="eyebrow">Warehouse</span>
		<h1>Orders</h1>
		<p>Every order the warehouse is preparing or has shipped.</p>
	</div>
	<span class="as-of"><span class="live-dot" aria-hidden="true"></span>{formatLoadedAt(data.loadedAt)}</span>
</header>

{#if data.loadFailed}
	<div class="notice" role="alert">The warehouse backend could not be reached, so no orders are shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are not shown.</div>
{/if}

{#if saveError}
	<div class="notice" role="alert">{saveError}</div>
{/if}

{#if !data.loadFailed}
	<section class="kpis" aria-label="Summary">
		{#each kpis as kpi (kpi.label)}
			<div class="kpi {kpi.tone}">
				<span class="kpi-label">{kpi.label}</span>
				<span class="kpi-value">{kpi.value.toLocaleString('en-GB')}</span>
				<span class="kpi-note">{kpi.note}</span>
			</div>
		{/each}
	</section>
{/if}

<section class="card">
	<div class="card-head">
		<div>
			<h2>All orders</h2>
			<span class="card-sub">Change the status as the order moves through the warehouse</span>
		</div>
		<FilterChips bind:value={filter} {options} />
	</div>
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>Order</th>
					<th>SKU</th>
					<th>Product</th>
					<th class="number">Quantity</th>
					<th>Status</th>
					<th>Change status</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as order (order.partId)}
					<tr>
						<td class="order-id">{order.id}</td>
						<td class="sku">{order.sku}</td>
						<td>{order.product ?? '–'}</td>
						<td class="number strong">{order.quantity}</td>
						<td>
							<Pill text={order.status} />
							{#if order.delayDays > 0}
								<span class="delay">+{order.delayDays} {order.delayDays === 1 ? 'day' : 'days'} delay</span>
							{/if}
							{#if !order.inStock}
								<span class="delay">Waiting for stock</span>
							{/if}
						</td>
						<td>
							<select
								class="status-select"
								aria-label="Status of order {order.id}"
								value={order.statusId}
								onchange={(event) => saveStatus(order, Number(event.currentTarget.value))}
							>
								{#each data.statuses as status (status.id)}
									<option value={status.id} disabled={!canHaveStatus(order, status.label)}>{status.label}</option>
								{/each}
							</select>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if visible.length === 0}
		<div class="empty">No orders with this status.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} orders</div>
</section>

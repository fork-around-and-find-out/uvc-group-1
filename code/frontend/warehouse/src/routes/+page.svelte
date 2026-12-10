<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatLoadedAt, ordersWithStatus } from '#lib/warehouse.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('All');
	let visible = $derived(ordersWithStatus(data.orders, filter));

	// One chip per status, with the number of orders in it
	let options = $derived(
		['All', ...data.statuses].map((status) => ({
			value: status,
			label: `${status} · ${ordersWithStatus(data.orders, status).length}`
		}))
	);
</script>

<div class="page-head">
	<div>
		<h1>Orders</h1>
		<p>Every order the warehouse is preparing or has shipped.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The warehouse backend could not be reached, so no orders are shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are not shown.</div>
{/if}

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>Order</th>
				<th>SKU</th>
				<th>Product</th>
				<th class="number">Quantity</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.partId)}
				<tr>
					<td>{order.id}</td>
					<td>{order.sku}</td>
					<td>{order.product ?? '–'}</td>
					<td class="number">{order.quantity}</td>
					<td>
						<Pill text={order.status} />
						{#if order.delayDays > 0}
							<span class="delay">+{order.delayDays} {order.delayDays === 1 ? 'day' : 'days'} delay</span>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders with this status.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} orders</div>
</div>

<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { AS_OF, formatDate, orders, ordersWithStatus, statuses } from '#lib/sampleData.ts';

	let filter = $state('All');
	let visible = $derived(ordersWithStatus(filter));

	// One chip per status, with the number of orders in it
	const options = ['All', ...statuses].map((status) => ({
		value: status,
		label: `${status} · ${ordersWithStatus(status).length}`
	}));
</script>

<div class="page-head">
	<div>
		<h1>Orders</h1>
		<p>Every order the warehouse is preparing or has shipped.</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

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
				<th>Expected dispatch</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{order.id}</td>
					<td>{order.sku}</td>
					<td>{order.product}</td>
					<td class="number">{order.quantity}</td>
					<td><Pill text={order.status} /></td>
					<td>{formatDate(order.expectedDispatch)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders with this status.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {orders.length} orders · Dates in CET</div>
</div>

<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { AS_OF, formatDate, gfuNumber, hongKongNumber, orders, ordersWithStatus, statuses } from '#lib/sampleData.ts';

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
		<h1>Purchase orders from GIFTS-4-U</h1>
		<p>Every order GIFTS-4-U has sent us, from receiving it to shipping.</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>Hong Kong order</th>
				<th>GIFTS-4-U order</th>
				<th>SKU · Product</th>
				<th class="number">Quantity</th>
				<th>Requested</th>
				<th>Expected shipping</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{hongKongNumber(order)}</td>
					<td>{gfuNumber(order)}</td>
					<td>
						{order.sku}
						<span class="sub">{order.product}</span>
					</td>
					<td class="number">{order.quantity}</td>
					<td>{formatDate(order.requested)}</td>
					<td>
						{formatDate(order.expectedShipping)}
						{#if order.delayDays > 0}
							<span class="delay">+{order.delayDays} days delay</span>
						{/if}
					</td>
					<td><Pill text={order.status} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders with this status.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {orders.length} purchase orders · Dates in CET</div>
</div>

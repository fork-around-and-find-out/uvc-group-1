<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { AS_OF, formatDimensions, formatWeight, isInternational, orders, ordersFor } from '#lib/sampleData.ts';

	let filter = $state('all');
	let visible = $derived(ordersFor(filter));

	const options = [
		{ value: 'all', label: `All · ${orders.length}` },
		{ value: 'international', label: `International · ${ordersFor('international').length}` },
		{ value: 'domestic', label: `Domestic · ${ordersFor('domestic').length}` },
		{ value: 'fragile', label: `Fragile · ${ordersFor('fragile').length}` }
	];
</script>

<div class="page-head">
	<div>
		<h1>Orders</h1>
		<p>The orders DHL currently has, from pick-up to delivery.</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>DHL order</th>
				<th>GFU order</th>
				<th>Route</th>
				<th>Dimensions (H × W × D)</th>
				<th>Status</th>
				<th>Tags</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{order.id}</td>
					<td>{order.gfuOrderId}</td>
					<td>{order.route.replace(' - ', ' → ')}</td>
					<td>
						{formatDimensions(order)}
						<span class="sub">{formatWeight(order.weightGrams)}</span>
					</td>
					<td><Pill text={order.status} /></td>
					<td>
						<div class="tags">
							<Pill text={isInternational(order) ? 'International' : 'Domestic'} />
							{#if order.fragile}
								<Pill text="Fragile" />
							{/if}
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {orders.length} orders</div>
</div>

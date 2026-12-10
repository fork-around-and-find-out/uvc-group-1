<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatDimensions, formatLoadedAt, formatWeight, isInternational, ordersFor } from '#lib/dhl.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('all');
	let visible = $derived(ordersFor(data.orders, filter));

	let options = $derived(
		[
			['all', 'All'],
			['international', 'International'],
			['domestic', 'Domestic'],
			['fragile', 'Fragile']
		].map(([value, label]) => ({ value, label: `${label} · ${ordersFor(data.orders, value).length}` }))
	);
</script>

<div class="page-head">
	<div>
		<h1>Orders</h1>
		<p>The orders DHL currently has, from pick-up to delivery.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The DHL backend could not be reached, so no orders are shown. Is the backend running?</div>
{/if}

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
	<div class="card-foot">Showing {visible.length} of {data.orders.length} orders</div>
</div>

<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { AS_OF, blanksArrived, formatDate, orders, ordersFor } from '#lib/sampleData.ts';

	let filter = $state('all');
	let visible = $derived(ordersFor(filter));

	// On its way + At PRINTZ + Picked up together are all orders
	const options = [
		{ value: 'all', label: `All · ${orders.length}` },
		{ value: 'on-the-way', label: `Blanks on their way · ${ordersFor('on-the-way').length}` },
		{ value: 'at-printz', label: `At PRINTZ · ${ordersFor('at-printz').length}` },
		{ value: 'picked-up', label: `Picked up · ${ordersFor('picked-up').length}` },
		{ value: 'customised', label: `Customised · ${ordersFor('customised').length}` }
	];
</script>

<div class="page-head">
	<div>
		<h1>Orders sent to PRINTZ</h1>
		<p>Every product to print, also the ones whose blanks are still on their way.</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>PRINTZ order</th>
				<th>GFU order</th>
				<th>SKU · Product</th>
				<th class="number">Quantity</th>
				<th>Customisation</th>
				<th>Arrival at PRINTZ</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{order.id}</td>
					<td>{order.gfuOrderId}</td>
					<td>
						{order.sku}
						<span class="sub">{order.product}</span>
					</td>
					<td class="number">{order.quantity}</td>
					<td>
						{#if order.customisation}
							“{order.customisation.text}”
							<span class="sub">
								{order.customisation.textColour} text{order.customisation.image ? ` · image: ${order.customisation.image}` : ''}
							</span>
						{:else}
							<span class="sub">No customisation (ready-made)</span>
						{/if}
					</td>
					<td>
						{blanksArrived(order) ? 'Arrived' : 'Expected'}
						<span class="sub">{formatDate(order.arrivalDate)}</span>
					</td>
					<td><Pill text={order.status} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {orders.length} orders · One PRINTZ order per product · Dates in CET</div>
</div>

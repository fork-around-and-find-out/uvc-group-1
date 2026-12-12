<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { controlTower, formatDay } from '#lib/controlTower.svelte.ts';
	import { partners } from '#lib/sampleData.ts';

	// The production orders come from the printz-service, with the products of the webshop order they are for
	let filter = $state('all');
	let visible = $derived(
		controlTower.productionOrders.filter((order) => {
			if (filter === 'production') return order.status === 'In production';
			if (filter === 'attention') return order.status === 'Delayed';
			return true;
		})
	);
</script>

<PageHeader title="Organisations / PRINTZ" subtitle={partners.printz.description} />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: 'All production' },
		{ value: 'production', label: 'In production' },
		{ value: 'attention', label: 'Needs attention' }
	]}
/>

{#if controlTower.productionOrdersFailed}
	<div class="notice" role="alert">PRINTZ could not be reached, so no production orders are shown.</div>
{/if}

<div class="grid-2">
	<Card
		title="Production orders"
		meta="{visible.length} records"
		footer="Expected delivery dates in CET, from the Control Tower order."
	>
		<table>
			<thead>
				<tr>
					<th>Order</th>
					<th>Products</th>
					<th>Expected delivery</th>
					<th>Status</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as order (order.id)}
					<tr>
						<td>
							#{order.orderId}
							<span class="sub">PRINTZ order {order.id}</span>
						</td>
						<!-- An order can have several products, each with its SKU under it -->
						<td>
							{#each order.items as item, i (i)}
								<div>{item.quantity} × {item.product} <span class="sub">{item.sku}</span></div>
							{:else}
								{order.sku}
							{/each}
						</td>
						<td>{order.expectedDelivery ? formatDay(order.expectedDelivery) : 'Not known'}</td>
						<td><Pill text={order.status} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if visible.length === 0}
			<div class="empty">No production orders match this filter.</div>
		{/if}
	</Card>

	<Problems partnerId="printz" />
</div>

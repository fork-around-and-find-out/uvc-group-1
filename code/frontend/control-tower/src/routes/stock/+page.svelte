<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import { formatDate, inbound, stock, stockStatus } from '#lib/sampleData.ts';

	const belowReorderPoint = stock.filter((item) => stockStatus(item) !== 'OK');
	const availableUnits = stock.reduce((sum, item) => sum + item.available, 0);

	let filter = $state('all');
	let visible = $derived(filter === 'all' ? stock : belowReorderPoint);
</script>

<PageHeader title="Stock" subtitle="Monitor blanks, availability and replenishment." />

<div class="grid-4">
	<StatCard label="Tracked SKUs" value={stock.length} hint="Across all blank products" icon="stock" />
	<StatCard label="Below reorder point" value={belowReorderPoint.length} hint="Review replenishment" tone="warning" icon="alert" />
	<StatCard label="Available units" value={availableUnits} hint="Excludes reserved stock" tone="ok" icon="orders" />
	<a href="/stock/inbound" class="stat-link">
		<StatCard
			label="Inbound deliveries"
			value={inbound.length}
			hint="Next arrival: {formatDate(inbound[0].expectedArrival)} →"
			tone="info"
			icon="truck"
		/>
	</a>
</div>

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All stock · ${stock.length}` },
		{ value: 'below', label: `Below reorder point · ${belowReorderPoint.length}` }
	]}
/>

<Card
	title="Blank product inventory"
	meta="Reorder points are shown in units"
	footer="Showing {visible.length} tracked SKUs · Availability is shared with production partners"
>
	<table>
		<thead>
			<tr>
				<th>SKU</th>
				<th>Product</th>
				<th>Available</th>
				<th>Reserved</th>
				<th>Reorder at</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as item (item.sku)}
				<tr>
					<td>{item.sku}</td>
					<td>{item.product}</td>
					<td>{item.available}</td>
					<td>{item.reserved}</td>
					<td>{item.reorderAt}</td>
					<td><Pill text={stockStatus(item)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
</Card>

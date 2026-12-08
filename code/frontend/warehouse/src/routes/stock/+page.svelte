<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { AS_OF, belowReorderPoint, stock, stockStatus } from '#lib/sampleData.ts';

	let filter = $state('all');
	let visible = $derived(filter === 'all' ? stock : belowReorderPoint());
</script>

<div class="page-head">
	<div>
		<h1>Stock</h1>
		<p>How many of each blank product are in the warehouse.</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All stock · ${stock.length}` },
		{ value: 'below', label: `Below reorder point · ${belowReorderPoint().length}` }
	]}
/>

<div class="card">
	<table>
		<thead>
			<tr>
				<th>SKU</th>
				<th>Product</th>
				<th class="number">Available</th>
				<th class="number">Reserved</th>
				<th class="number">Reorder at</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as item (item.sku)}
				<tr>
					<td>{item.sku}</td>
					<td>{item.product}</td>
					<td class="number">{item.available}</td>
					<td class="number">{item.reserved}</td>
					<td class="number">{item.reorderAt}</td>
					<td><Pill text={stockStatus(item)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	<div class="card-foot">
		Showing {visible.length} of {stock.length} SKUs · Available excludes stock reserved for orders
	</div>
</div>

<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { belowReorderPoint, formatLoadedAt, stockStatus } from '#lib/warehouse.ts';
	import type { StockData } from './+page.ts';

	let { data }: { data: StockData } = $props();

	let filter = $state('all');
	let below = $derived(belowReorderPoint(data.stock));
	let visible = $derived(filter === 'all' ? data.stock : below);
</script>

<div class="page-head">
	<div>
		<h1>Stock</h1>
		<p>How many of each blank product are in the warehouse.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The warehouse backend could not be reached, so no stock is shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are not shown.</div>
{/if}

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All stock · ${data.stock.length}` },
		{ value: 'below', label: `Below reorder point · ${below.length}` }
	]}
/>

<div class="card">
	<table>
		<thead>
			<tr>
				<th>SKU</th>
				<th>Product</th>
				<th class="number">In stock</th>
				<th class="number">Reorder at</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as item (item.sku)}
				<tr>
					<td>{item.sku}</td>
					<td>{item.product ?? '–'}</td>
					<td class="number">{item.quantity}</td>
					<td class="number">{item.threshold ?? '–'}</td>
					<td><Pill text={stockStatus(item)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No stock to show.</div>
	{/if}
	<div class="card-foot">
		Showing {visible.length} of {data.stock.length} SKUs · Orders from the webshop are subtracted from the stock when they are created
	</div>
</div>

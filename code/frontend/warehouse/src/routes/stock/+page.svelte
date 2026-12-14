<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { belowReorderPoint, formatLoadedAt, stockStatus } from '#lib/warehouse.ts';
	import type { StockData } from './+page.ts';

	let { data }: { data: StockData } = $props();

	let filter = $state('all');
	let below = $derived(belowReorderPoint(data.stock));
	let visible = $derived(filter === 'all' ? data.stock : below);

	// The numbers in the tiles above the table
	let kpis = $derived([
		{ label: 'SKUs', value: data.stock.length, note: 'blank products in the warehouse', tone: 'accent' },
		{
			label: 'Units in stock',
			value: data.stock.reduce((total, item) => total + item.quantity, 0),
			note: 'of all SKUs together',
			tone: 'info'
		},
		{ label: 'Below reorder point', value: below.length, note: 'need a restock', tone: 'warning' },
		{
			label: 'Out of stock',
			value: data.stock.filter((item) => stockStatus(item) === 'Out of stock').length,
			note: 'none left',
			tone: 'danger'
		}
	]);
</script>

<header class="page-head">
	<div>
		<span class="eyebrow">Warehouse</span>
		<h1>Stock</h1>
		<p>How many of each blank product are in the warehouse.</p>
	</div>
	<span class="as-of"><span class="live-dot" aria-hidden="true"></span>{formatLoadedAt(data.loadedAt)}</span>
</header>

{#if data.loadFailed}
	<div class="notice" role="alert">The warehouse backend could not be reached, so no stock is shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are not shown.</div>
{/if}

{#if !data.loadFailed}
	<section class="kpis" aria-label="Summary">
		{#each kpis as kpi (kpi.label)}
			<div class="kpi {kpi.tone}">
				<span class="kpi-label">{kpi.label}</span>
				<span class="kpi-value">{kpi.value.toLocaleString('en-GB')}</span>
				<span class="kpi-note">{kpi.note}</span>
			</div>
		{/each}
	</section>
{/if}

<section class="card">
	<div class="card-head">
		<div>
			<h2>Stock per SKU</h2>
			<span class="card-sub">A purchase order goes to Hong Kong when a SKU gets below its reorder point</span>
		</div>
		<FilterChips
			bind:value={filter}
			options={[
				{ value: 'all', label: `All stock · ${data.stock.length}` },
				{ value: 'below', label: `Below reorder point · ${below.length}` }
			]}
		/>
	</div>
	<div class="table-wrap">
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
						<td class="sku">{item.sku}</td>
						<td>{item.product ?? '–'}</td>
						<td class="number strong">{item.quantity}</td>
						<td class="number">{item.threshold ?? '–'}</td>
						<td><Pill text={stockStatus(item)} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if visible.length === 0}
		<div class="empty">No stock to show.</div>
	{/if}
	<div class="card-foot">
		Showing {visible.length} of {data.stock.length} SKUs · Orders from the webshop are subtracted from the stock when they are created
	</div>
</section>

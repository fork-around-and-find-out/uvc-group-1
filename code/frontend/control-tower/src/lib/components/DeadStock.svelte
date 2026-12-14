<script lang="ts">
	import Card from './Card.svelte';
	import type { ApiStockItem } from '#lib/api.ts';
	import { formatDay } from '#lib/controlTower.svelte.ts';
	import { DEFAULT_DEAD_STOCK_DAYS, MAX_DEAD_STOCK_DAYS, deadStock, parseDays } from '#lib/deadStock.ts';
	import type { SalesTrendsResult } from '#lib/salesTrends.ts';

	// US-032: the products in the warehouse that haven't sold within the period the CEO sets, the most stock first,
	// so they can stop re-ordering them
	let { stock, stockFailed, sales }: { stock: ApiStockItem[]; stockFailed: boolean; sales: SalesTrendsResult } = $props();

	let typedDays: number | null = $state(DEFAULT_DEAD_STOCK_DAYS);
	let days = $derived(parseDays(typedDays));
	let items = $derived(sales.trends && days !== null ? deadStock(stock, sales.trends, days) : []);
</script>

<Card
	title="Dead stock"
	meta={sales.trends && !stockFailed ? `${items.length} ${items.length === 1 ? 'product' : 'products'}` : undefined}
	footer="In stock, but not sold in the chosen period · the most stock first"
>
	<div class="card-body">
		<label class="threshold">
			Not sold in the last
			<input
				type="number"
				min="1"
				max={MAX_DEAD_STOCK_DAYS}
				step="1"
				inputmode="numeric"
				aria-invalid={days === null ? 'true' : undefined}
				bind:value={typedDays}
			/>
			days
		</label>
		{#if days === null}
			<span class="threshold-error" role="alert">Enter a whole number of days from 1 to {MAX_DEAD_STOCK_DAYS}</span>
		{/if}
	</div>

	{#if sales.error}
		<div class="card-body">
			<p class="sub" role="alert">Could not load the sales, so the dead stock can't be shown. {sales.error}</p>
		</div>
	{:else if stockFailed}
		<div class="card-body">
			<p class="sub" role="alert">The stock could not be loaded, so the dead stock can't be shown.</p>
		</div>
	{:else if days !== null}
		<div class="table-scroll">
			<table class="trend-table">
				<thead>
					<tr>
						<th>Product</th>
						<th class="num">In stock</th>
						<th>Last sale</th>
					</tr>
				</thead>
				<tbody>
					{#each items as item (item.sku)}
						<tr>
							<td>
								{item.title ?? item.sku}
								<span class="sub">{item.sku}</span>
							</td>
							<td class="num"><strong>{item.quantity.toLocaleString('en-GB')}</strong></td>
							<td>{item.lastSoldAt ? formatDay(item.lastSoldAt) : 'Not in the last 12 months'}</td>
						</tr>
					{:else}
						<tr><td class="empty" colspan="3">Every product in stock sold in the last {days} days.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Card>

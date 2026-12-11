<script lang="ts">
	import Card from './Card.svelte';
	import { PERIODS, formatAverage, formatTotal, type SalesTrendsResult } from '#lib/salesTrends.ts';

	// US-031: per product the units sold in the last 4 weeks, 3 months and 12 months, with the average per week or month
	let { result }: { result: SalesTrendsResult } = $props();

	let trends = $derived(result.trends);
</script>

<Card title="Sales trends" meta="Units sold per product" footer={trends ? 'Counted back from today · calculated from the webshop orders' : undefined}>
	{#if result.error}
		<div class="card-body">
			<p class="sub" role="alert">Could not load the sales trends. {result.error}</p>
		</div>
	{/if}

	{#if trends}
		<div class="table-scroll">
			<table class="trend-table">
				<thead>
					<tr>
						<th rowspan="2">Product</th>
						{#each PERIODS as period (period.key)}
							<th class="num period-start" colspan="2" scope="colgroup">{period.label}</th>
						{/each}
					</tr>
					<tr>
						{#each PERIODS as period (period.key)}
							<th class="num period-start">Total</th>
							<th class="num">{period.per}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each trends.products as product (product.sku)}
						<tr>
							<td>
								{product.title}
								<span class="sub">{product.sku}</span>
							</td>
							{#each PERIODS as period (period.key)}
								<td class="num period-start"><strong>{formatTotal(product[period.key].total)}</strong></td>
								<td class="num">{formatAverage(product[period.key].average)}</td>
							{/each}
						</tr>
					{:else}
						<tr><td class="empty" colspan={1 + PERIODS.length * 2}>No products yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Card>

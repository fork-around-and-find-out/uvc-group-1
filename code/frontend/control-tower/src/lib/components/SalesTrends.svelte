<script lang="ts">
	import Card from './Card.svelte';
	import {
		PERIODS,
		TOP_PRODUCTS,
		TREND_LABELS,
		formatAverage,
		formatTotal,
		type SalesTrendsResult
	} from '#lib/salesTrends.ts';

	// US-031: one row per product with the units sold in the last 4 weeks, 3 months and 12 months
	// (total and average per week or month) and whether it is selling more or less than usual
	let { result }: { result: SalesTrendsResult } = $props();

	let showAll = $state(false);
	let trends = $derived(result.trends);
	let products = $derived(trends ? (showAll ? trends.products : trends.products.slice(0, TOP_PRODUCTS)) : []);
	let hidden = $derived(trends ? trends.products.length - TOP_PRODUCTS : 0);
</script>

<Card
	title="Sales trends"
	meta={trends ? `Top ${Math.min(TOP_PRODUCTS, trends.products.length)} by units sold in the last 12 months` : undefined}
	footer={trends ? 'Total units sold · average per week (wk) or month (mo) · counted back from today' : undefined}
>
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
						<th>Product</th>
						{#each PERIODS as period (period.key)}
							<th class="num">{period.label}</th>
						{/each}
						<th>Trend</th>
					</tr>
				</thead>
				<tbody>
					{#each products as product (product.sku)}
						{@const trend = TREND_LABELS[product.trend]}
						<tr>
							<td title={product.sku}>{product.title}</td>
							{#each PERIODS as period (period.key)}
								<td class="num">
									<strong>{formatTotal(product[period.key].total)}</strong>
									<span class="avg">{formatAverage(product[period.key].average)}/{period.per}</span>
								</td>
							{/each}
							<td>
								<span class="pill {trend.tone}">
									{#if trend.arrow}<span aria-hidden="true">{trend.arrow}</span>{/if}
									{trend.text}
								</span>
							</td>
						</tr>
					{:else}
						<tr><td class="empty" colspan={PERIODS.length + 2}>No products yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if hidden > 0}
			<div class="card-body trend-toggle">
				<button type="button" class="btn-outline" aria-expanded={showAll} onclick={() => (showAll = !showAll)}>
					{showAll ? `Show top ${TOP_PRODUCTS} only` : `Show all ${trends.products.length} products`}
				</button>
			</div>
		{/if}
	{/if}
</Card>

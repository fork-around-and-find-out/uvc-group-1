<script lang="ts">
	import Card from './Card.svelte';
	import FilterChips from './FilterChips.svelte';
	import { formatDate } from '#lib/sampleData.ts';
	import {
		PERIODS,
		VIEWS,
		monthLabel,
		weekLabel,
		type ProductSales,
		type SalesTrendsResult
	} from '#lib/salesTrends.ts';

	// US-031: units sold per product per week or per month, for the chosen period.
	// Choosing a period opens ?period=..., which loads the trends for it again.
	let { result, view = $bindable('week') }: { result: SalesTrendsResult; view?: string } = $props();

	let trends = $derived(result.trends);
	let columns = $derived(
		!trends ? [] : view === 'month' ? trends.months.map(monthLabel) : trends.weeks.map(weekLabel)
	);
	const unitsOf = (product: ProductSales) => (view === 'month' ? product.perMonth : product.perWeek);
</script>

<Card
	title="Sales trends"
	meta="Units sold per product"
	footer={trends ? `Since ${formatDate(trends.from)} · calculated from the webshop orders` : undefined}
>
	<div class="card-body">
		<nav class="chips" aria-label="Period">
			{#each PERIODS as option (option.value)}
				<a
					class="chip"
					class:active={option.value === result.period}
					aria-current={option.value === result.period ? 'page' : undefined}
					href="?period={option.value}"
				>
					{option.label}
				</a>
			{/each}
		</nav>
		<FilterChips options={VIEWS} bind:value={view} />

		{#if result.error}
			<p class="sub" role="alert">Could not load the sales trends. {result.error}</p>
		{/if}
	</div>

	{#if trends}
		<div class="table-scroll">
			<table class="trend-table">
				<thead>
					<tr>
						<th>Product</th>
						{#each columns as column, i (i)}
							<th class="num">{column}</th>
						{/each}
						<th class="num">Total</th>
					</tr>
				</thead>
				<tbody>
					{#each trends.products as product (product.sku)}
						<tr>
							<td>
								{product.title}
								<span class="sub">{product.sku}</span>
							</td>
							{#each unitsOf(product) as units, i (i)}
								<td class="num">{units}</td>
							{/each}
							<td class="num"><strong>{product.totalUnits}</strong></td>
						</tr>
					{:else}
						<tr><td class="empty" colspan={columns.length + 2}>No products yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Card>

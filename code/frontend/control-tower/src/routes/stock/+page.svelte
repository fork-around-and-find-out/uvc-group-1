<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import StockTasks from '#lib/components/StockTasks.svelte';
	import { setStockThreshold, type ApiStockItem } from '#lib/api.ts';
	import { formatDay } from '#lib/controlTower.svelte.ts';
	import { onTheWay } from '#lib/purchaseOrders.ts';
	import { parseThreshold, stockLevelStatus } from '#lib/stock.ts';
	import type { StockPageData } from './+page.ts';

	let { data }: { data: StockPageData } = $props();

	// The rows change when a threshold is saved, so the status and the counts follow at once
	// svelte-ignore state_referenced_locally
	let stock: ApiStockItem[] = $state(data.stock);

	let belowThreshold = $derived(stock.filter((item) => stockLevelStatus(item) !== 'OK'));
	// The purchase orders from Hong Kong, the first to arrive first
	let inbound = $derived(onTheWay(data.purchaseOrders));
	let nextArrival = $derived(inbound[0]?.expectedArrival);
	let availableUnits = $derived(stock.reduce((sum, item) => sum + item.quantity, 0));

	let filter = $state('all');
	let visible = $derived(filter === 'all' ? stock : belowThreshold);

	// What is typed in each threshold field, and how saving it went, by SKU
	// svelte-ignore state_referenced_locally
	let drafts: Record<string, number | null> = $state(Object.fromEntries(data.stock.map((item) => [item.sku, item.threshold])));
	let saving: Record<string, boolean> = $state({});
	let errors: Record<string, string> = $state({});

	async function saveThreshold(event: SubmitEvent, sku: string) {
		event.preventDefault();
		const threshold = parseThreshold(drafts[sku]);
		if (threshold === null) {
			errors[sku] = 'Enter a whole number of 0 or more';
			return;
		}

		saving[sku] = true;
		delete errors[sku];
		try {
			const updated = await setStockThreshold(sku, threshold);
			stock = stock.map((item) => (item.sku === sku ? updated : item));
			drafts[sku] = updated.threshold;
		} catch (err) {
			errors[sku] = err instanceof Error ? err.message : 'The threshold could not be saved';
		} finally {
			saving[sku] = false;
		}
	}
</script>

<PageHeader title="Stock" subtitle="Monitor blanks and set when each product is re-ordered." />

{#if data.loadFailed}
	<div class="notice" role="alert">The stock could not be loaded: the warehouse could not be reached.</div>
{/if}

<div class="grid-4">
	<StatCard label="Tracked SKUs" value={stock.length} hint="Across all blank products" icon="stock" />
	<StatCard label="Below re-order threshold" value={belowThreshold.length} hint="Review replenishment" tone="warning" icon="alert" />
	<StatCard label="Units in stock" value={availableUnits} hint="In the warehouse now" tone="ok" icon="orders" />
	<a href="/stock/inbound" class="stat-link">
		<StatCard
			label="Inbound deliveries"
			value={inbound.length}
			hint={nextArrival ? `Next arrival: ${formatDay(nextArrival)} →` : 'View deliveries →'}
			tone="info"
			icon="truck"
		/>
	</a>
</div>

<div class="section">
	<StockTasks tasks={data.stockTasks} titles={data.titles} />
</div>

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All stock · ${stock.length}` },
		{ value: 'below', label: `Below re-order threshold · ${belowThreshold.length}` }
	]}
/>

<Card
	title="Blank product inventory"
	meta="Thresholds are in units; a product is re-ordered when its stock drops below it"
	footer="Showing {visible.length} tracked SKUs · Thresholds are saved in the warehouse"
>
	<table>
		<thead>
			<tr>
				<th>SKU</th>
				<th>Product</th>
				<th>In stock</th>
				<th>Re-order threshold</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as item (item.sku)}
				<tr>
					<td>{item.sku}</td>
					<td>{data.titles[item.sku] ?? '—'}</td>
					<td>{item.quantity}</td>
					<td>
						<form class="threshold" onsubmit={(event) => saveThreshold(event, item.sku)}>
							<input
								type="number"
								min="0"
								step="1"
								inputmode="numeric"
								aria-label="Re-order threshold for {item.sku}"
								aria-invalid={errors[item.sku] ? 'true' : undefined}
								bind:value={drafts[item.sku]}
							/>
							<!-- Greyed out while the field holds the saved threshold, so it dims once a save has gone through -->
							<button
								type="submit"
								class="btn-save"
								disabled={saving[item.sku] || parseThreshold(drafts[item.sku]) === item.threshold}
							>
								{saving[item.sku] ? 'Saving…' : 'Save'}
							</button>
							{#if errors[item.sku]}
								<span class="threshold-error" role="alert">{errors[item.sku]}</span>
							{/if}
						</form>
					</td>
					<td><Pill text={stockLevelStatus(item)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
</Card>

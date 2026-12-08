<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { partners, stock, stockStatus } from '#lib/sampleData.ts';

	let filter = $state('all');
	let visible = $derived(filter === 'all' ? stock : stock.filter((item) => stockStatus(item) !== 'OK'));
</script>

<PageHeader title="Organisations / Hong Kong" subtitle={partners['hong-kong'].description} />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: 'All stock' },
		{ value: 'below', label: 'Below reorder point' }
	]}
/>

<div class="grid-2">
	<Card title="Stock availability" meta="{visible.length} records" footer="Available quantities exclude reserved stock.">
		<table>
			<thead>
				<tr>
					<th>SKU</th>
					<th>Product</th>
					<th>Available</th>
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
						<td>{item.reorderAt}</td>
						<td><Pill text={stockStatus(item)} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Card>

	<Problems partnerId="hong-kong" />
</div>

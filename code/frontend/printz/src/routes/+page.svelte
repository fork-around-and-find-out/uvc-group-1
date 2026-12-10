<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatLoadedAt, rowsFor } from '#lib/printz.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('all');
	let visible = $derived(rowsFor(data.rows, filter));

	// At PRINTZ + Picked up together are all orders
	let options = $derived(
		[
			['all', 'All'],
			['at-printz', 'At PRINTZ'],
			['picked-up', 'Picked up'],
			['customised', 'Customised']
		].map(([value, label]) => ({ value, label: `${label} · ${rowsFor(data.rows, value).length}` }))
	);
</script>

<div class="page-head">
	<div>
		<h1>Orders sent to PRINTZ</h1>
		<p>Every product to print, with its customisation.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The PRINTZ backend could not be reached, so no orders are shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the products and customisations are not shown.</div>
{/if}

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>PRINTZ order</th>
				<th>GFU order</th>
				<th>SKU · Product</th>
				<th class="number">Quantity</th>
				<th>Customisation</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as row, i (`${row.id}-${row.sku}-${i}`)}
				<tr>
					<td>{row.id}</td>
					<td>{row.gfuOrderId}</td>
					<td>
						{#if row.sku}
							{row.sku}
							<span class="sub">{row.product}</span>
						{:else}
							–
							<span class="sub">Not found in the webshop</span>
						{/if}
					</td>
					<td class="number">{row.quantity ?? '–'}</td>
					<td>
						{#if row.customisation}
							“{row.customisation.text}”
							<span class="sub">
								{row.customisation.textColour} text · Text size: {row.customisation.textSize}{#if row.customisation.image}
									· image: <a href={row.customisation.image.url} target="_blank" rel="noopener noreferrer">{row.customisation.image.name}</a>{/if}
							</span>
						{:else if row.sku}
							<span class="sub">No customisation (ready-made)</span>
						{:else}
							–
						{/if}
					</td>
					<td><Pill text={row.status} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.rows.length} products · One row per product of a GFU order</div>
</div>

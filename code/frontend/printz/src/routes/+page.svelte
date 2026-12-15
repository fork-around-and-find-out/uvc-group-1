<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { changePrintzStatus } from '#lib/api.ts';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatLoadedAt, isFirstRowOfOrder, READY_FOR_PICKUP, rowsFor, type PrintzRow } from '#lib/printz.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('all');
	let visible = $derived(rowsFor(data.rows, filter));

	// To do + Ready for Pickup together are all orders
	let options = $derived(
		[
			['all', 'All'],
			['to-do', 'To do'],
			['ready', 'Ready for Pickup'],
			['customised', 'Customised']
		].map(([value, label]) => ({ value, label: `${label} · ${rowsFor(data.rows, value).length}` }))
	);

	// The numbers in the tiles above the table. Each order counts once, also when it has several products
	const orderCount = (rows: PrintzRow[]) => new Set(rows.map((row) => row.id)).size;
	let kpis = $derived([
		{ label: 'Orders', value: orderCount(data.rows), note: 'sent by GIFTS-4-U', tone: 'accent' },
		{ label: 'To do', value: orderCount(rowsFor(data.rows, 'to-do')), note: 'still to print', tone: 'info' },
		{
			label: 'Delayed',
			value: orderCount(data.rows.filter((row) => row.delay > 0)),
			note: 'with a reported delay',
			tone: 'warning'
		},
		{
			label: READY_FOR_PICKUP,
			value: orderCount(rowsFor(data.rows, 'ready')),
			note: 'waiting for DHL',
			tone: 'ok'
		}
	]);

	// Shown when a status could not be saved
	let saveError = $state('');

	async function saveStatus(orderId: number, statusId: number) {
		try {
			await changePrintzStatus(orderId, statusId);
			saveError = '';
		} catch {
			saveError = `The status of PRINTZ order ${orderId} could not be saved. Try again.`;
		}
		// Load the orders again, so the page shows what the backend has now
		await invalidateAll();
	}
</script>

<header class="page-head">
	<div>
		<span class="eyebrow">Production</span>
		<h1>Orders sent to PRINTZ</h1>
		<p>Every product to print, with its customisation.</p>
	</div>
	<span class="as-of"><span class="live-dot" aria-hidden="true"></span>{formatLoadedAt(data.loadedAt)}</span>
</header>

{#if data.loadFailed}
	<div class="notice" role="alert">The PRINTZ backend could not be reached, so no orders are shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the products and customisations are not shown.</div>
{/if}

{#if saveError}
	<div class="notice" role="alert">{saveError}</div>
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
			<h2>Products to print</h2>
			<span class="card-sub">Change the status of an order on its first product</span>
		</div>
		<FilterChips bind:value={filter} {options} />
	</div>
	<div class="table-wrap">
		<table class="printz-table">
			<thead>
				<tr>
					<th>PRINTZ order</th>
					<th>GFU order</th>
					<th>SKU · Product</th>
					<th class="number">Quantity</th>
					<th>Customisation</th>
					<th>Status</th>
					<th>Change status</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as row, i (`${row.id}-${row.sku}-${i}`)}
					<tr>
						<td class="order-id">{row.id}</td>
						<td>
							{row.gfuOrderId}
							{#if row.customerType === 'B2B'}
								<span class="sub">B2B · produced first</span>
							{/if}
						</td>
						<td>
							{#if row.sku}
								<span class="sku">{row.sku}</span>
								<span class="sub">{row.product}</span>
							{:else}
								–
								<span class="sub">Not found in the webshop</span>
							{/if}
						</td>
						<td class="number strong">{row.quantity ?? '–'}</td>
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
						<td>
							<Pill text={row.status} />
							{#if row.delay > 0}
								<span class="delay">+{row.delay} {row.delay === 1 ? 'day' : 'days'} delay</span>
							{/if}
						</td>
						<td>
							{#if isFirstRowOfOrder(visible, i)}
								<select
									class="status-select"
									aria-label="Status of PRINTZ order {row.id}"
									value={row.statusId}
									onchange={(event) => saveStatus(row.id, Number(event.currentTarget.value))}
								>
									{#each data.statuses as status (status.id)}
										<option value={status.id}>{status.label}</option>
									{/each}
								</select>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.rows.length} products · One row per product of a GFU order</div>
</section>

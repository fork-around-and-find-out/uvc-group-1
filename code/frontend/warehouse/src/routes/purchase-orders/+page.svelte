<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { confirmReception, type PurchaseOrder } from '#lib/api.ts';
	import Pill from '#lib/components/Pill.svelte';
	import { formatLoadedAt } from '#lib/warehouse.ts';
	import type { PurchaseOrdersData } from './+page.ts';

	let { data }: { data: PurchaseOrdersData } = $props();

	// What to show as the status: the latest one, or why there is none yet
	const statusOf = (po: PurchaseOrder) => po.status ?? (po.sent ? 'Sent' : 'Not sent');

	const formatArrival = (date: string | null) =>
		date
			? new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam' })
			: '–';

	// Shown when a reception could not be saved
	let saveError = $state('');
	// The purchase order that is being confirmed, so its button can't be clicked twice
	let confirming: number | null = $state(null);

	async function confirm(po: PurchaseOrder) {
		confirming = po.id;
		try {
			await confirmReception(po.id);
			saveError = '';
		} catch {
			saveError = `The reception of PO-${po.id} could not be saved. Try again.`;
		}
		confirming = null;
		// Load the purchase orders again, so the page shows what the Control Tower has now
		await invalidateAll();
	}
</script>

<div class="page-head">
	<div>
		<h1>Purchase orders</h1>
		<p>Stock ordered from Hong Kong. Confirm the reception once it has arrived in the warehouse.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The Control Tower could not be reached, so no purchase orders are shown. Is the backend running?</div>
{:else if data.productsMissing}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are not shown.</div>
{/if}

{#if saveError}
	<div class="notice" role="alert">{saveError}</div>
{/if}

<div class="card">
	<table>
		<thead>
			<tr>
				<th>Purchase order</th>
				<th>SKU</th>
				<th>Product</th>
				<th class="number">Quantity</th>
				<th>For order</th>
				<th>Status</th>
				<th>Expected arrival</th>
				<th>Reception</th>
			</tr>
		</thead>
		<tbody>
			{#each data.purchaseOrders as po (po.id)}
				<tr>
					<td class="nowrap">PO-{po.id}</td>
					<td class="nowrap">{po.sku}</td>
					<td>{po.product ?? '–'}</td>
					<td class="number">{po.quantity}</td>
					<td>{po.orderId ?? 'Stock'}</td>
					<td><Pill text={statusOf(po)} /></td>
					<td>{formatArrival(po.expectedArrival)}</td>
					<td>
						{#if po.status === 'Received'}
							<span class="done">Received</span>
						{:else if po.status !== 'Delivered'}
							<span class="done">Not here yet</span>
						{:else}
							<button class="confirm-button" disabled={confirming !== null} onclick={() => confirm(po)}>
								Confirm reception
							</button>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if data.purchaseOrders.length === 0}
		<div class="empty">No purchase orders yet.</div>
	{/if}
	<div class="card-foot">
		A reception can be confirmed once DHL delivered it. Confirming adds the full quantity to the stock; orders that were waiting for it move to Picking
	</div>
</div>
<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatDay } from '#lib/controlTower.svelte.ts';
	import { isLate, onTheWay, poNumber, purposeOf, refreshPurchaseOrders, statusOf } from '#lib/purchaseOrders.ts';
	import { formatParcel } from '#lib/sampleData.ts';
	import type { InboundData } from './+page.ts';

	let { data }: { data: InboundData } = $props();
	$effect(refreshPurchaseOrders);

	let inbound = $derived(onTheWay(data.purchaseOrders));
	let count = $derived(`${inbound.length} purchase ${inbound.length === 1 ? 'order' : 'orders'}`);
</script>

<PageHeader title="Inbound deliveries" subtitle="{count} on their way from Hong Kong Novelty Goods Inc." />

<p><a href="/stock">← Back to Stock</a></p>

<Card title="Purchase orders on the way" meta={count} footer="Expected arrival dates in CET">
	{#if data.error}
		<p class="empty" role="alert">Could not load the purchase orders. {data.error}</p>
	{:else}
		<table>
			<thead>
				<tr>
					<th>Purchase order</th>
					<th>SKU</th>
					<th>Quantity</th>
					<th>For order</th>
					<th>Status</th>
					<th>Expected arrival</th>
					<th>Shipped by · Dimensions</th>
				</tr>
			</thead>
			<tbody>
				{#each inbound as po (po.id)}
					{@const parcel = data.parcels?.[po.id]}
					<tr class:late={isLate(po)}>
						<td>{poNumber(po)}</td>
						<td>{po.sku}</td>
						<td>{po.quantity.toLocaleString('en-GB')}</td>
						<td>{purposeOf(po)}</td>
						<td>
							<Pill text={statusOf(po)} />
							{#if isLate(po)}
								<Pill text="Late" />
							{/if}
						</td>
						<td>{po.expectedArrival ? formatDay(po.expectedArrival) : '–'}</td>
						<td>
							{#if parcel}
								DHL International
								<span class="sub">{formatParcel(parcel)}</span>
							{:else}
								<span class="sub">{data.parcels ? 'Not at DHL yet' : 'DHL could not be reached'}</span>
							{/if}
						</td>
					</tr>
				{:else}
					<tr><td colspan="7" class="empty">Nothing is on its way.</td></tr>
				{/each}
			</tbody>
		</table>
	{/if}
</Card>

<script lang="ts">
	import { page } from '$app/state';
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { controlTower, formatDay, type ShipmentView } from '#lib/controlTower.svelte.ts';
	import { poNumber, purposeOf, refreshPurchaseOrders } from '#lib/purchaseOrders.ts';
	import { partners } from '#lib/sampleData.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	$effect(refreshPurchaseOrders);

	// The shipments come from the dhl-service, on all three routes goods travel
	const routes = ['Hong Kong → Warehouse', 'Warehouse → PRINTZ', 'PRINTZ → Customer'];

	// The supply chain overview on the Dashboard opens this page on one route, as /organisations/dhl?route=...
	let route = $state(page.url.searchParams.get('route') ?? 'all');
	let visible = $derived(
		route === 'all' ? controlTower.shipments : controlTower.shipments.filter((shipment) => shipment.route === route)
	);

	// What DHL brings from Hong Kong is a purchase order, not a customer order: the number is the purchase order's.
	// Its expected arrival is the one on the Hong Kong page
	const purchaseOrderOf = (shipment: ShipmentView) =>
		shipment.international ? data.purchaseOrders.find((po) => po.id === shipment.orderId) : undefined;
</script>

<PageHeader title="Organisations / DHL" subtitle={partners.dhl.description} />

<FilterChips
	bind:value={route}
	options={[{ value: 'all', label: 'All routes' }, ...routes.map((name) => ({ value: name, label: name }))]}
/>

{#if controlTower.shipmentsFailed}
	<div class="notice" role="alert">DHL could not be reached, so no shipments are shown.</div>
{/if}

<div class="grid-2">
	<Card
		title="Shipments · {route === 'all' ? 'All routes' : route}"
		meta="{visible.length} records"
		footer="Expected delivery dates in CET: at the customer from the Control Tower order, at the end of the other routes from DHL."
	>
		<table>
			<thead>
				<tr>
					<th>Order</th>
					<th>Route</th>
					<th>DHL status</th>
					<th>Expected delivery</th>
					<th>International</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as shipment (shipment.id)}
					{@const po = purchaseOrderOf(shipment)}
					{@const expected = po?.expectedArrival ?? shipment.expectedDelivery}
					<tr>
						<td>
							{#if shipment.international}
								<span class="nowrap">{poNumber({ id: shipment.orderId })}</span>
								{#if po && po.orderId !== null}<span class="sub">For order {purposeOf(po)}</span>{/if}
							{:else}
								#{shipment.orderId}
							{/if}
						</td>
						<td>{shipment.route}</td>
						<td><Pill text={shipment.status} /></td>
						<td>{expected ? formatDay(expected) : 'Not known'}</td>
						<td>{shipment.international ? 'Yes' : 'No'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if visible.length === 0}
			<div class="empty">No shipments on this route.</div>
		{/if}
	</Card>

	<Problems partnerId="dhl" />
</div>

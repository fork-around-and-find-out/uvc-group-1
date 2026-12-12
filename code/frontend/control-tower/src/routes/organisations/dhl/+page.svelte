<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { controlTower, formatDay } from '#lib/controlTower.svelte.ts';
	import { partners } from '#lib/sampleData.ts';

	// The shipments come from the dhl-service, on all three routes goods travel
	const routes = ['Hong Kong → Warehouse', 'Warehouse → PRINTZ', 'PRINTZ → Customer'];

	let route = $state('all');
	let visible = $derived(
		route === 'all' ? controlTower.shipments : controlTower.shipments.filter((shipment) => shipment.route === route)
	);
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
					<tr>
						<td>#{shipment.orderId}</td>
						<td>{shipment.route}</td>
						<td><Pill text={shipment.status} /></td>
						<td>{shipment.expectedDelivery ? formatDay(shipment.expectedDelivery) : 'Not known'}</td>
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

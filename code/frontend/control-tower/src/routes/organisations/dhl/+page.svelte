<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { formatDate, formatParcel, partners, shipments } from '#lib/sampleData.ts';

	// DHL International (overseas) and DHL Netherlands (domestic) are shown separately (demo feedback)
	let network = $state('International');
	let visible = $derived(shipments.filter((shipment) => shipment.network === network));
</script>

<PageHeader title="Organisations / DHL" subtitle={partners.dhl.description} />

<FilterChips
	bind:value={network}
	options={[
		{ value: 'International', label: 'DHL International' },
		{ value: 'Netherlands', label: 'DHL Netherlands' }
	]}
/>

<div class="grid-2">
	<Card title="Active shipments · DHL {network}" meta="{visible.length} records" footer="All dates shown in CET.">
		<table>
			<thead>
				<tr>
					<th>Shipment</th>
					<th>Order</th>
					<th>Service · Dimensions</th>
					<th>Delivery</th>
					<th>Status</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as shipment (shipment.id)}
					<tr>
						<td>{shipment.id}</td>
						<td>{shipment.orderId}</td>
						<td>
							{shipment.service}
							<span class="sub">{formatParcel(shipment.parcel)}</span>
						</td>
						<td>{formatDate(shipment.delivery)}</td>
						<td><Pill text={shipment.status} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Card>

	<Problems partnerId="dhl" />
</div>

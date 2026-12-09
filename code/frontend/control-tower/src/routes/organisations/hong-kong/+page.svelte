<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { formatDate, inbound, partners } from '#lib/sampleData.ts';

	// What matters about Hong Kong is what it sends us: the purchase orders on their way.
	// Stock levels are on the Stock page.
</script>

<PageHeader title="Organisations / Hong Kong" subtitle={partners['hong-kong'].description} />

<div class="grid-2">
	<Card
		title="Inbound shipments"
		meta="{inbound.length} purchase orders"
		footer="Expected arrival dates in CET · Stock levels are on the Stock page"
	>
		<table>
			<thead>
				<tr>
					<th>PO / Hong Kong reference</th>
					<th>SKU</th>
					<th>Quantity</th>
					<th>Status</th>
					<th>Expected arrival</th>
				</tr>
			</thead>
			<tbody>
				{#each inbound as po (po.poId)}
					<tr>
						<td>
							{po.poId}
							<span class="sub">{po.supplierRef}</span>
						</td>
						<td>{po.sku}</td>
						<td>{po.quantity}</td>
						<td><Pill text={po.status} /></td>
						<td>
							{formatDate(po.expectedArrival)}
							{#if po.delayDays > 0}
								<span class="delay">+{po.delayDays} days delay</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Card>

	<Problems partnerId="hong-kong" />
</div>

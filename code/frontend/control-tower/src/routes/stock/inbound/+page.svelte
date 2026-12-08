<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatDate, inbound } from '#lib/sampleData.ts';
</script>

<PageHeader
	title="Inbound deliveries"
	subtitle="{inbound.length} purchase orders on their way from Hong Kong Novelty Goods Inc."
/>

<p><a href="/stock">← Back to Stock</a></p>

<Card title="Purchase orders on the way" meta="{inbound.length} purchase orders" footer="Expected arrival dates in CET">
	<table>
		<thead>
			<tr>
				<th>PO / Supplier reference</th>
				<th>SKU</th>
				<th>Quantity</th>
				<th>Status</th>
				<th>Expected arrival</th>
				<th>Shipped by · Box</th>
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
					<td>{formatDate(po.expectedArrival)}</td>
					<td>DHL International · {po.box}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</Card>

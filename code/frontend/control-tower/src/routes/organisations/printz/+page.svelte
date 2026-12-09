<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { formatDate, partners, productionOrders } from '#lib/sampleData.ts';

	let filter = $state('all');
	let visible = $derived(
		productionOrders.filter((order) => {
			if (filter === 'production') return order.status === 'In production';
			if (filter === 'attention') return order.status === 'Printer fault' || order.status === 'Awaiting stock';
			return true;
		})
	);
</script>

<PageHeader title="Organisations / PRINTZ" subtitle={partners.printz.description} />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: 'All production' },
		{ value: 'production', label: 'In production' },
		{ value: 'attention', label: 'Needs attention' }
	]}
/>

<div class="grid-2">
	<Card title="Production orders" meta="{visible.length} records" footer="All dates shown in CET.">
		<table>
			<thead>
				<tr>
					<th>Order</th>
					<th>Product</th>
					<th>Quantity</th>
					<th>Due date</th>
					<th>Status</th>
				</tr>
			</thead>
			<tbody>
				{#each visible as order (order.id)}
					<tr>
						<td>
							{order.id}
							<span class="sub">{order.orderId}</span>
						</td>
						<td>{order.product}</td>
						<td>{order.quantity}</td>
						<td>{formatDate(order.dueDate)}</td>
						<td><Pill text={order.status} /></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Card>

	<Problems partnerId="printz" />
</div>

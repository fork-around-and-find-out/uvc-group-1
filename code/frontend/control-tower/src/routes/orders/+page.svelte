<script lang="ts">
	import { page } from '$app/state';
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatDate, openOrderCount, orders, partners } from '#lib/sampleData.ts';

	let filter = $state('all');

	// The search box in the header opens this page as /orders?q=...
	let search = $derived(page.url.searchParams.get('q') ?? '');

	let visible = $derived(
		orders
			.filter((order) => {
				if (filter === 'all') return true;
				if (filter === 'B2B' || filter === 'B2C') return order.customer.type === filter;
				if (filter === 'attention') return order.needsAttention;
				return order.status === filter;
			})
			.filter((order) =>
				`${order.id} ${order.customer.name} ${order.sku} ${order.product} ${order.status}`
					.toLowerCase()
					.includes(search.toLowerCase())
			)
	);
</script>

<PageHeader title="Orders" subtitle="Track every personalised order, from production to delivery." />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All · ${openOrderCount}` },
		{ value: 'B2B', label: 'B2B' },
		{ value: 'B2C', label: 'B2C' },
		{ value: 'attention', label: `Needs attention · ${orders.filter((o) => o.needsAttention).length}` },
		{ value: 'In production', label: 'In production' },
		{ value: 'Shipped', label: 'Shipped' }
	]}
/>

<Card
	title={search ? `Results for “${search}”` : 'All orders'}
	meta="Sorted by latest update"
	footer="Showing {visible.length} of {openOrderCount} orders · All delivery dates shown in CET"
>
	<table>
		<thead>
			<tr>
				<th>Order</th>
				<th>Customer</th>
				<th>SKU</th>
				<th>Product</th>
				<th>Current owner</th>
				<th>Status</th>
				<th>Expected delivery</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{order.id}</td>
					<td>
						{order.customer.name}
						<ContactLinks customer={order.customer} />
						<span class="sub"><Pill text={order.customer.type} /></span>
					</td>
					<td>{order.sku}</td>
					<td>{order.product}</td>
					<td><a href="/organisations/{order.currentOwner}">{partners[order.currentOwner].name}</a></td>
					<td><Pill text={order.status} /></td>
					<td>
						{formatDate(order.expectedDelivery)}
						{#if order.delayDays > 0}
							<span class="delay">+{order.delayDays} {order.delayDays === 1 ? 'day' : 'days'} delay</span>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
</Card>

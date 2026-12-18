<script lang="ts">
	import { page } from '$app/state';
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { controlTower, formatDay, type OrderView } from '#lib/controlTower.svelte.ts';

	// The supply chain overview on the Dashboard opens this page on a status, as /orders?status=Delivered
	let filter = $state(page.url.searchParams.get('status') ?? 'all');

	// The search box in the header opens this page as /orders?q=...
	let search = $derived(page.url.searchParams.get('q') ?? '');

	let orders = $derived(controlTower.orders);
	let lateCount = $derived(orders.filter((order) => order.daysLate > 0).length);
	// A filter chip for every status the orders have
	let statuses = $derived([...new Set(orders.map((order) => order.status))]);

	// Everything the search box looks in: order number, customer, SKUs, products, owner and status
	const searchText = (order: OrderView) =>
		[
			`#${order.id}`,
			order.customer?.name ?? `Customer #${order.customerId}`,
			...order.items.map((item) => `${item.sku} ${item.product}`),
			order.ownerName,
			order.status
		]
			.join(' ')
			.toLowerCase();

	let visible = $derived(
		orders
			.filter((order) => {
				if (filter === 'all') return true;
				if (filter === 'B2B' || filter === 'B2C') return order.customer?.type === filter;
				if (filter === 'attention') return order.daysLate > 0;
				return order.status === filter;
			})
			.filter((order) => searchText(order).includes(search.toLowerCase()))
	);
</script>

<PageHeader title="Orders" subtitle="Track every personalised order, from production to delivery." />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All · ${orders.length}` },
		{ value: 'B2B', label: 'B2B' },
		{ value: 'B2C', label: 'B2C' },
		{ value: 'attention', label: `Needs attention · ${lateCount}` },
		...statuses.map((status) => ({ value: status, label: status }))
	]}
/>

<Card
	title={search ? `Results for “${search}”` : 'All orders'}
	meta="Open orders first, by expected delivery"
	footer="Showing {visible.length} of {orders.length} orders · All delivery dates shown in CET"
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
					<td>#{order.id}</td>
					<td>
						{#if order.customer}
							{order.customer.name}
							<ContactLinks customer={order.customer} />
							<span class="sub"><Pill text={order.customer.type} /></span>
						{:else}
							Customer #{order.customerId}
						{/if}
					</td>
					<!-- An order can have several products: one line each -->
					<td>
						{#each order.items as item, i (i)}
							<div>{item.sku}</div>
						{:else}
							–
						{/each}
					</td>
					<td>
						{#each order.items as item, i (i)}
							<div>{item.quantity} × {item.product}</div>
						{:else}
							–
						{/each}
					</td>
					<td>
						{#if order.partner}
							<a href="/organisations/{order.partner}">{order.ownerName}</a>
						{:else if order.ownerName === 'Warehouse'}
							<!-- The warehouse has no organisation page, its stock is on the Stock page -->
							<a href="/stock">{order.ownerName}</a>
						{:else}
							{order.ownerName}
						{/if}
					</td>
					<td><Pill text={order.status} /></td>
					<td>
						{formatDay(order.estimatedDelivery)}
						{#if order.daysLate > 0}
							<span class="delay">+{order.daysLate} {order.daysLate === 1 ? 'day' : 'days'} late</span>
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

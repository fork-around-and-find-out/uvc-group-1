<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { formatLoadedAt, gfuNumber, hongKongNumber, ordersWithStatus, type HongKongData } from '#lib/hongKong.ts';

	let { data }: { data: HongKongData } = $props();

	let filter = $state('All');
	let visible = $derived(ordersWithStatus(data.orders, filter));

	// One chip per status, with the number of orders in it
	let options = $derived(
		['All', ...data.statuses].map((status) => ({
			value: status,
			label: `${status} · ${ordersWithStatus(data.orders, status).length}`
		}))
	);
</script>

<div class="page-head">
	<div>
		<h1>Purchase orders from GIFTS-4-U</h1>
		<p>Every order GIFTS-4-U has sent us, from receiving it to shipping.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The Hong Kong service could not be reached, so no orders can be shown. Try again later.</div>
{:else if data.productsFailed}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are missing.</div>
{/if}

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>Hong Kong order</th>
				<th>GIFTS-4-U order</th>
				<th>SKU · Product</th>
				<th class="number">Quantity</th>
				<th>Status</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{hongKongNumber(order)}</td>
					<td>{gfuNumber(order)}</td>
					<td>
						{order.sku}
						{#if order.product}
							<span class="sub">{order.product}</span>
						{/if}
					</td>
					<td class="number">{order.quantity.toLocaleString('en-GB')}</td>
					<td>
						<Pill text={order.status} />
						{#if order.delayDays > 0}
							<span class="delay">+{order.delayDays} days delay</span>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">{data.orders.length === 0 ? 'No purchase orders yet.' : 'No orders with this status.'}</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} purchase orders</div>
</div>

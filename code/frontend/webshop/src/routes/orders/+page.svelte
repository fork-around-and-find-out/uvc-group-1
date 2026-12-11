<script lang="ts">
	import { getCustomerOrders } from '#lib/api.ts';
	import Pill from '#lib/components/Pill.svelte';
	import { delayDays, formatDate, formatDateTime, giftsText, isOnItsWay, latestUpdateText, statusText } from '#lib/orders.ts';
	import { keepFresh } from '#lib/refresh.ts';
	import { DELIVERY_CENTS, formatPrice } from '#lib/sampleData.ts';

	let { data } = $props();
	// The orders as loaded, replaced by the ones each refresh reads (also when the first load failed)
	let orders = $derived(data.orders);

	// While the page is open, DHL can pick an order up or deliver it
	$effect(() => {
		const customer = data.customer;
		if (!customer) return;
		return keepFresh(async () => {
			orders = await getCustomerOrders(customer.id);
		});
	});
</script>

<h1>My orders</h1>
<p class="subtitle">Follow your gifts from production to your door.</p>

{#if !data.customer}
	<div class="card narrow">
		<p>Log in to see your orders.</p>
		<a class="btn-primary" href="/login?next=/orders">Log in</a>
	</div>
{:else if orders === null}
	<p class="notice" role="alert">Your orders could not be loaded. Please try again in a moment.</p>
{:else if orders.length === 0}
	<div class="card">
		<p>You haven’t ordered anything yet.</p>
		<a class="btn-primary" href="/">Go to the shop</a>
	</div>
{:else}
	<div class="card">
		<table>
			<thead>
				<tr><th>Order</th><th>Gifts</th><th>Placed</th><th>Total</th><th>Status</th><th>Expected delivery</th></tr>
			</thead>
			<tbody>
				{#each orders as order (order.id)}
					<tr>
						<td><a href="/orders/{order.id}">#{order.id}</a></td>
						<td>{giftsText(order)}</td>
						<td>{formatDate(order.createdAt)}</td>
						<td>{formatPrice(order.priceCents + DELIVERY_CENTS)}</td>
						<td>
							<Pill text={statusText(order.status.label)} />
							<!-- The latest update the Control Tower has, and when (US-042) -->
							{#if order.tracking?.latest}
								<div class="muted small">{latestUpdateText(order.tracking.latest)}</div>
								<div class="muted small">{formatDateTime(order.tracking.latest.changedAt)}</div>
							{/if}
						</td>
						<td>
							{#if order.estimatedDelivery && isOnItsWay(order)}
								{formatDate(order.estimatedDelivery)}
								{#if delayDays(order) > 0}
									<div class="muted small">Delayed {delayDays(order)} {delayDays(order) === 1 ? 'day' : 'days'}</div>
								{/if}
							{:else}
								<span class="muted">–</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

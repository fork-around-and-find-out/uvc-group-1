<script lang="ts">
	import Pill from '#lib/components/Pill.svelte';
	import { formatPrice, orders } from '#lib/sampleData.ts';
</script>

<h1>My orders</h1>
<p class="subtitle">Follow your gifts from production to your door.</p>

<div class="card">
	<table>
		<thead>
			<tr><th>Order</th><th>Gift</th><th>Placed</th><th>Total</th><th>Status</th></tr>
		</thead>
		<tbody>
			{#each orders as order (order.id)}
				<tr>
					<td><a href="/orders/{order.id}">{order.id}</a></td>
					<td>{order.product}</td>
					<td>{order.placed}</td>
					<td>{formatPrice(order.priceCents * order.quantity + order.deliveryCents)}</td>
					<td><Pill text={order.status} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

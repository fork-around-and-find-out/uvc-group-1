<script lang="ts">
	import Pill from '#lib/components/Pill.svelte';
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import { formatPrice } from '#lib/sampleData.ts';

	let { data } = $props();
	let order = $derived(data.order);
	let subtotal = $derived(order.priceCents * order.quantity);
</script>

<p class="breadcrumb"><a href="/orders">My orders</a> / {order.id}</p>
<h1>My order · {order.id}</h1>
<p class="subtitle">A little something personal. Here’s how your order is coming along.</p>

<div class="card steps">
	{#each order.steps as step (step.label)}
		<div class="step" class:done={step.done}>
			<strong>{step.label}</strong>
			<span class="muted">{step.date}</span>
		</div>
	{/each}
</div>

{#if order.delay}
	<div class="notice" role="status">
		<h2>Your gift is taking a little longer</h2>
		<p>{order.delay}</p>
		<p class="muted">We’re keeping an eye on it and will email you when there’s an update.</p>
	</div>
{/if}

<div class="grid-2">
	<div>
		<div class="card">
			<h2>Your personalised gift</h2>
			<div class="grid-2">
				<ProductPreview label="Print preview" text={order.personalisation} />
				<div>
					<strong>{order.product}</strong>
					<p class="muted">{order.details}</p>
					<p class="muted">Personalisation: “{order.personalisation}”</p>
					<div class="row"><span>Quantity: {order.quantity}</span><span>{formatPrice(subtotal)}</span></div>
				</div>
			</div>
		</div>

		<div class="card">
			<div class="row">
				<div>
					<strong>On its way with {order.shipment.carrier}</strong> · Box {order.shipment.box}
					<div class="muted">Standard delivery · Tracking {order.shipment.tracking}</div>
				</div>
				<Pill text={order.shipment.status} />
			</div>
		</div>
	</div>

	<div class="card">
		<h2>Order summary</h2>
		<p class="muted">Placed {order.placed}</p>
		<div class="row"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
		<div class="row"><span>Standard delivery</span><span>{formatPrice(order.deliveryCents)}</span></div>
		<div class="row total"><span>Total</span><span>{formatPrice(subtotal + order.deliveryCents)}</span></div>
		<p class="muted">VAT included · Paid by card</p>
	</div>
</div>

<div class="card">
	<h2>Something not quite right?</h2>
	<p class="muted">You can request a return for this item using Return an item.</p>
	<a class="btn-outline" href="/orders/{order.id}/return">Return an item</a>
</div>

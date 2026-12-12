<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Pill from '#lib/components/Pill.svelte';
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import { STATUS, canConfirmReceipt, canReturn, confirmReceipt, getOrder, hasStatus } from '#lib/api.ts';
	import { formatDeliveryDate } from '#lib/delivery.ts';
	import {
		delayText,
		formatDate,
		formatDateTime,
		isOnItsWay,
		latestUpdateText,
		paymentMethodText,
		progressOf,
		statusText
	} from '#lib/orders.ts';
	import { isNewer, keepFresh } from '#lib/refresh.ts';
	import { DELIVERY_CENTS, formatPrice } from '#lib/sampleData.ts';

	let { data } = $props();
	// The order as loaded, replaced by the newer one each refresh reads
	let order = $derived(data.order);
	let steps = $derived(progressOf(order));
	// The delays reported on the order (US-042). While its own status is the delay (payment delayed), the webshop's
	// one is already told above them.
	let delays = $derived(
		(order.tracking?.delays ?? []).filter((delay) => !(order.status.delay > 0 && delay.organization === 'Webshop'))
	);

	// While the page is open, DHL can pick the order up or deliver it, and the expected delivery can move
	$effect(() => {
		const id = String(data.order.id);
		return keepFresh(async () => {
			const fresh = await getOrder(id);
			if (fresh && isNewer(fresh, order)) order = fresh;
		});
	});

	let confirming = $state(false);
	let error: string | null = $state(null);

	// The webshop-service sets the order to 'received' and tells the Control Tower; the page then shows the new status
	async function confirm() {
		confirming = true;
		error = null;
		try {
			await confirmReceipt(order.id);
			await invalidateAll();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Your confirmation could not be saved';
		} finally {
			confirming = false;
		}
	}
</script>

<p class="breadcrumb"><a href="/orders">My orders</a> / #{order.id}</p>
<h1>My order · #{order.id}</h1>
<p class="subtitle">A little something personal. Here’s how your order is coming along.</p>

<div class="card">
	<div class="row">
		<div>
			<strong>{order.status.description}</strong>
			{#if order.estimatedDelivery}
				<div class="muted">Expected delivery: {formatDeliveryDate(new Date(order.estimatedDelivery))}</div>
			{/if}
			<!-- The latest update the Control Tower has, and when (US-042) -->
			{#if order.tracking?.latest}
				<div class="muted">
					Latest update: {latestUpdateText(order.tracking.latest)} · {formatDateTime(order.tracking.latest.changedAt)}
				</div>
			{/if}
		</div>
		<Pill text={statusText(order.status.label)} />
	</div>
</div>

<div class="card steps">
	{#each steps as step (step.label)}
		<div class="step" class:done={step.done} class:current={step.current} aria-current={step.current ? 'step' : undefined}>
			<strong>{step.label}</strong>
		</div>
	{/each}
</div>

<!-- A status with a delay (e.g. a payment that hasn't arrived), or a delay another service reported (e.g. DHL's road
     accident, or Hong Kong restocking a product later), moved the expected delivery later -->
{#if isOnItsWay(order) && (order.status.delay > 0 || delays.length > 0)}
	<div class="notice" role="status">
		<h2>Your gift is taking a little longer</h2>
		{#if order.status.delay > 0}
			<p>{order.status.description}. This adds {order.status.delay} days to the delivery.</p>
		{/if}
		{#if delays.length > 0}
			<ul class="delays">
				{#each delays as delay, index (index)}
					<li>{delayText(delay)}</li>
				{/each}
			</ul>
		{/if}
		<p class="muted">
			{order.status.delay > 0 ? 'We’ve emailed you the new delivery date.' : 'The expected delivery above already includes this.'}
		</p>
	</div>
{/if}

<div class="grid-2">
	<div class="card">
		<h2>Your gifts</h2>
		{#each order.orderParts as part (part.id)}
			<div class="grid-2 order-part">
				<ProductPreview label={part.orderPartText ? 'Print preview' : 'Ready-made'} text={part.orderPartText?.text ?? part.product.title} />
				<div>
					<strong>{part.product.title}</strong>
					<p class="muted">{part.sku}</p>
					{#if part.orderPartText}
						<p class="muted">Personalisation: “{part.orderPartText.text}” in {part.orderPartText.color}</p>
					{/if}
					<div class="row"><span>Quantity: {part.quantity}</span><span>{formatPrice(part.product.priceCents * part.quantity)}</span></div>
				</div>
			</div>
		{/each}
	</div>

	<div class="card">
		<h2>Order summary</h2>
		<p class="muted">Placed {formatDate(order.createdAt)}</p>
		<div class="row"><span>Subtotal</span><span>{formatPrice(order.priceCents)}</span></div>
		<div class="row"><span>Standard delivery</span><span>{formatPrice(DELIVERY_CENTS)}</span></div>
		<div class="row total"><span>Total</span><span>{formatPrice(order.priceCents + DELIVERY_CENTS)}</span></div>
		<p class="muted">VAT included · Paid by {paymentMethodText(order.paymentMethod)}</p>
	</div>
</div>

{#if canConfirmReceipt(order)}
	<div class="card">
		<h2>Did your gifts arrive?</h2>
		<p class="muted">Let us know once everything arrived complete and undamaged.</p>
		{#if error}
			<p class="notice" role="alert">{error}</p>
		{/if}
		<button class="btn-primary" type="button" onclick={confirm} disabled={confirming}>
			{confirming ? 'Confirming…' : 'Confirm receipt'}
		</button>
	</div>
{:else if hasStatus(order, STATUS.received)}
	<p class="notice ok" role="status">You confirmed that your gifts arrived on {formatDate(order.updatedAt)}. Enjoy!</p>
{/if}

<div class="card">
	<h2>Something not quite right?</h2>
	{#if canReturn(order)}
		<p class="muted">You can request a return for this order using Return an item.</p>
		<a class="btn-outline" href="/orders/{order.id}/return">Return an item</a>
	{:else if hasStatus(order, STATUS.returnRequested)}
		<p class="muted">You requested a return for this order. We’ll email you the new delivery date.</p>
	{:else}
		<p class="muted">You can return your gifts once they’re delivered.</p>
	{/if}
</div>

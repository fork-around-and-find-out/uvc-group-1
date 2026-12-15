<script lang="ts">
	import DeliveryTime from '#lib/components/DeliveryTime.svelte';
	import { STATUS, hasStatus, placeOrder, type PlacedOrder } from '#lib/api.ts';
	import { cart, cartAsOrderParts, cartQuantityOf, cartTotalCents, changeQuantity, emptyCart } from '#lib/cart.svelte.ts';
	import { estimateDelivery, formatDeliveryDate, orderDelivery } from '#lib/delivery.ts';
	import { DELIVERY_CENTS, MAX_QUANTITY, formatPrice, paymentMethods } from '#lib/sampleData.ts';
	import { session } from '#lib/session.svelte.ts';

	let { data } = $props();

	const countries = ['Netherlands', 'Belgium', 'Germany', 'France', 'United Kingdom'];

	let subtotal = $derived(cartTotalCents());

	// How many of a product the warehouse has (asked when the page opened); null when it didn't answer
	const inStock = (sku: string) => (data.stockOf ? data.stockOf(sku) : null);

	// US-006: the whole order arrives with its slowest product. Items of one product share its stock (cartQuantityOf).
	let arrives = $derived(
		orderDelivery(cart.map((item) => estimateDelivery(cartQuantityOf(item.product.sku), inStock(item.product.sku))))
	);

	// The browser only submits the form once every required field is filled in, and only a logged-in customer can
	// submit it. The webshop-service saves the order for them; paid by card or Wero it goes on to the warehouse straight
	// away, paid by bank transfer it waits for the payment. The cart is only emptied once the order is saved, so a
	// failed attempt can be retried.
	// The address fields are sent as one line, e.g. 'Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands'.
	let placed: PlacedOrder | null = $state(null);
	let placing = $state(false);
	let error: string | null = $state(null);

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!session.customer) return;
		const form = new FormData(event.currentTarget as HTMLFormElement);
		const field = (name: string) => String(form.get(name) ?? '').trim();
		const paymentMethod = field('paymentMethod');
		const deliveryAddress = `${field('name')}, ${field('street')}, ${field('postcode')} ${field('city')}, ${field('country')}`;
		placing = true;
		error = null;
		try {
			placed = await placeOrder({ customerId: session.customer.id, paymentMethod, deliveryAddress, parts: cartAsOrderParts() });
			emptyCart();
		} catch (err) {
			error = err instanceof Error ? err.message : 'The order could not be placed';
		} finally {
			placing = false;
		}
	}
</script>

<p class="breadcrumb"><a href="/cart">Cart</a> / Checkout</p>
<h1>Checkout</h1>

{#if placed}
	<div class="card">
		<h2>Thank you for your order!</h2>
		<p>Your order number is <strong>{placed.id}</strong>.</p>
		{#if placed.estimatedDelivery}
			<p>Expected delivery: <strong>{formatDeliveryDate(new Date(placed.estimatedDelivery))}</strong></p>
		{/if}
		{#if hasStatus(placed, STATUS.placed)}
			<p class="muted">We’ll start making your gifts as soon as your bank transfer arrives.</p>
		{:else}
			<p class="muted">Your payment arrived, so we’re starting on your gifts straight away.</p>
		{/if}
		<a class="btn-primary" href="/orders/{placed.id}">Follow your order</a>
	</div>
{:else if cart.length === 0}
	<p class="subtitle">Your cart is empty.</p>
	<a class="btn-primary" href="/">Go to the shop</a>
{:else}
	<p class="subtitle">Where should we send your gifts, and how would you like to pay?</p>

	<form {onsubmit}>
		<div class="grid-2">
			<div>
				<div class="card">
					<h2>Delivery address</h2>
					<div class="fields">
						<label>
							Full name
							<input name="name" autocomplete="name" required />
						</label>
						<label>
							Street and house number
							<input name="street" autocomplete="street-address" required />
						</label>
						<label>
							Postcode
							<input name="postcode" autocomplete="postal-code" required />
						</label>
						<label>
							City
							<input name="city" autocomplete="address-level2" required />
						</label>
						<label>
							Country
							<select name="country" autocomplete="country-name" required>
								{#each countries as country (country)}
									<option>{country}</option>
								{/each}
							</select>
						</label>
					</div>
				</div>

				<div class="card">
					<h2>Payment method</h2>
					{#each paymentMethods as method (method.value)}
						<label class="radio">
							<input type="radio" name="paymentMethod" value={method.value} required />
							{method.label}
						</label>
					{/each}
				</div>
			</div>

			<div class="card">
				<h2>Order summary</h2>
				<!-- Each product with its quantity and estimated delivery; changing the quantity updates both straight away -->
				{#each cart as item, index (index)}
					<div class="order-line">
						<div class="row">
							<span>
								{item.product.title}
								{#if item.text}
									<span class="muted">· “{item.text}” in {item.textColour.toLowerCase()}</span>
								{/if}
							</span>
							<span>{formatPrice(item.product.priceCents * item.quantity)}</span>
						</div>
						<label class="quantity">
							Quantity
							<input
								type="number"
								value={item.quantity}
								min="1"
								max={MAX_QUANTITY}
								required
								oninput={(event) => changeQuantity(index, event.currentTarget.valueAsNumber)}
							/>
						</label>
						<DeliveryTime ordered={cartQuantityOf(item.product.sku)} inStock={inStock(item.product.sku)} />
					</div>
				{/each}
				<div class="row"><span>Standard delivery</span><span>{formatPrice(DELIVERY_CENTS)}</span></div>
				<div class="row total"><span>Total</span><span>{formatPrice(subtotal + DELIVERY_CENTS)}</span></div>
				<p class="muted">VAT included</p>
				{#if arrives}
					<p class="order-arrives">
						Your order arrives: <strong>{formatDeliveryDate(arrives)}</strong>
						{#if cart.length > 1}
							<span class="muted">Everything comes together, with the product that takes longest.</span>
						{/if}
					</p>
				{/if}
				{#if error}
					<p class="notice" role="alert">Your order could not be placed: {error}. Please try again.</p>
				{/if}
				{#if session.customer}
					<p class="muted">Ordering as {session.customer.username} ({session.customer.email})</p>
					<button class="btn-primary" type="submit" disabled={placing}>{placing ? 'Placing order…' : 'Place order'}</button>
				{:else}
					<!-- The cart stays filled while the customer logs in or registers, and they come straight back here -->
					<p class="notice" role="status">Log in or register to place your order. Your cart stays as it is.</p>
					<div class="actions">
						<a class="btn-primary" href="/login?next=/checkout">Log in</a>
						<a class="btn-outline" href="/register?next=/checkout">Register</a>
					</div>
				{/if}
			</div>
		</div>
	</form>
{/if}

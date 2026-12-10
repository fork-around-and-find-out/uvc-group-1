<script lang="ts">
	import DeliveryTime from '#lib/components/DeliveryTime.svelte';
	import { cart, cartQuantityOf, cartTotalCents, changeQuantity, emptyCart } from '#lib/cart.svelte.ts';
	import { DELIVERY_CENTS, MAX_QUANTITY, formatPrice, paymentMethods } from '#lib/sampleData.ts';

	let { data } = $props();

	const countries = ['Netherlands', 'Belgium', 'Germany', 'France', 'United Kingdom'];

	let subtotal = $derived(cartTotalCents());

	// How many of a product the warehouse has (asked when the page opened); null when it didn't answer
	const inStock = (sku: string) => (data.stockOf ? data.stockOf(sku) : null);

	// There is no backend yet, so placing an order only empties the cart and says thank you.
	// The browser only submits the form once every required field is filled in.
	let placed = $state(false);

	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		emptyCart();
		placed = true;
	}
</script>

<p class="breadcrumb"><a href="/cart">Cart</a> / Checkout</p>
<h1>Checkout</h1>

{#if placed}
	<div class="card">
		<h2>Thank you for your order!</h2>
		<p class="muted">You will get an email with your expected delivery date.</p>
		<a class="btn-primary" href="/orders">Go to My orders</a>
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
				<button class="btn-primary" type="submit">Place order</button>
			</div>
		</div>
	</form>
{/if}

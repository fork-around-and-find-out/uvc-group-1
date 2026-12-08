<script lang="ts">
	import { cart, cartTotalCents, emptyCart, removeFromCart } from '#lib/cart.svelte.ts';
	import { DELIVERY_CENTS, formatPrice } from '#lib/sampleData.ts';

	let subtotal = $derived(cartTotalCents());

	// There is no backend yet, so placing an order only empties the cart and says thank you
	let placed = $state(false);

	function placeOrder() {
		emptyCart();
		placed = true;
	}
</script>

<h1>Cart</h1>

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
	<p class="subtitle">Check your gifts before you place the order.</p>

	<div class="grid-2">
		<div class="card">
			<table>
				<thead>
					<tr><th>Product</th><th>Quantity</th><th>Price</th><th></th></tr>
				</thead>
				<tbody>
					{#each cart as item, index (index)}
						<tr>
							<td>
								{item.product.title}
								{#if item.text}
									<div class="muted">“{item.text}” in {item.textColour.toLowerCase()}</div>
								{/if}
							</td>
							<td>{item.quantity}</td>
							<td>{formatPrice(item.product.priceCents * item.quantity)}</td>
							<td>
								<button class="link-button" type="button" onclick={() => removeFromCart(index)}>Remove</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="card">
			<h2>Order summary</h2>
			<div class="row"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
			<div class="row"><span>Standard delivery</span><span>{formatPrice(DELIVERY_CENTS)}</span></div>
			<div class="row total"><span>Total</span><span>{formatPrice(subtotal + DELIVERY_CENTS)}</span></div>
			<p class="muted">VAT included</p>
			<button class="btn-primary" type="button" onclick={placeOrder}>Place order</button>
		</div>
	</div>
{/if}

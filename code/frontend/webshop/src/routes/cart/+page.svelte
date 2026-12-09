<script lang="ts">
	import { cart, cartTotalCents, removeFromCart } from '#lib/cart.svelte.ts';
	import { DELIVERY_CENTS, formatPrice } from '#lib/sampleData.ts';

	let subtotal = $derived(cartTotalCents());
</script>

<h1>Cart</h1>

{#if cart.length === 0}
	<p class="subtitle">Your cart is empty.</p>
	<a class="btn-primary" href="/">Go to the shop</a>
{:else}
	<p class="subtitle">Check your gifts, then go to checkout to add your address and payment method.</p>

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
			<a class="btn-primary" href="/checkout">Go to checkout</a>
		</div>
	</div>
{/if}

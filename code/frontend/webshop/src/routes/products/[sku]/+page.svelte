<script lang="ts">
	import { goto } from '$app/navigation';
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import RestockNote from '#lib/components/RestockNote.svelte';
	import StockLevel from '#lib/components/StockLevel.svelte';
	import { addToCart, cartQuantityOf } from '#lib/cart.svelte.ts';
	import { MAX_QUANTITY, formatPrice } from '#lib/sampleData.ts';
	import { shortageOf } from '#lib/stock.ts';

	// A ready-made product; customizable products have their own page (/personalise/<product>)
	let { data } = $props();
	let product = $derived(data.product);

	let quantity = $state(1);

	// Whether the warehouse has too few for this quantity together with what's already in the cart (as the checkout
	// counts it); the page then reassures the customer that it can still be ordered
	let inCart = $derived(cartQuantityOf(product.sku));
	let shortage = $derived(shortageOf(data.quantity, quantity, inCart));

	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		addToCart({ product, quantity, text: '', textColour: '' });
		goto('/cart');
	}
</script>

<p class="breadcrumb"><a href="/">Shop</a> / {product.title}</p>

<div class="grid-2">
	<div class="card large-preview">
		<ProductPreview label="Ready-made" text={product.title} />
	</div>

	<div class="card">
		<h1>{product.title}</h1>
		<p class="muted">{product.summary}</p>
		<p class="price">{formatPrice(product.priceCents)}</p>
		<p><StockLevel quantity={data.quantity} /></p>

		<form {onsubmit}>
			<label>
				Quantity
				<input
					type="number"
					bind:value={quantity}
					min="1"
					max={MAX_QUANTITY}
					required
					aria-describedby={shortage ? 'restock-note' : undefined}
				/>
			</label>
			<RestockNote inStock={data.quantity} ordered={quantity} {inCart} />
			<button class="btn-primary" type="submit">Add to cart</button>
		</form>
	</div>
</div>

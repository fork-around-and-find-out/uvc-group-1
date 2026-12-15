<script lang="ts">
	import { shortageOf } from '#lib/stock.ts';

	// Reassures the customer that a product the warehouse has too few of can still be ordered: we restock it,
	// which takes a little longer (US-075); the checkout shows by when it arrives. Nothing when there's enough,
	// or when the stock is unknown.
	// `inStock` is what the warehouse has (null when it didn't answer), `ordered` the quantity the customer chose,
	// `inCart` how many of the product are already in their cart.
	let { inStock, ordered, inCart = 0 }: { inStock: number | null; ordered: number | null | undefined; inCart?: number } = $props();

	let shortage = $derived(shortageOf(inStock, ordered, inCart));
</script>

{#if shortage}
	<!-- role="status": announced by screen readers when the quantity changes; the quantity field also points to it -->
	<p id="restock-note" class="restock-note" role="status">
		{#if shortage === 'out of stock'}
			Out of stock right now, but you can still order it. We’ll restock it for you, so it will take a little longer to arrive.
		{:else if inCart > 0}
			We have {inStock?.toLocaleString('en-GB')} in stock and there are already {inCart.toLocaleString('en-GB')} in your cart, so
			we’ll restock the rest for you. Your order will take a little longer to arrive.
		{:else}
			We have {inStock?.toLocaleString('en-GB')} in stock, so we’ll restock the rest for you. Your order will take a little longer to
			arrive.
		{/if}
		You’ll see the delivery date at checkout.
	</p>
{/if}

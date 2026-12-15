<script lang="ts">
	import { RESTOCK_DAYS, estimateDelivery, formatDeliveryDate } from '#lib/delivery.ts';

	// How many of a product are ordered, and how many the warehouse has (null when it didn't answer).
	// The estimate follows both straight away.
	let { ordered, inStock }: { ordered: number; inStock: number | null } = $props();
	let estimate = $derived(estimateDelivery(ordered, inStock));
</script>

<div class="delivery-time">
	<span class="pill {estimate.includesRestock ? 'warning' : 'ok'}">Estimated delivery: {formatDeliveryDate(estimate.date)}</span>
	{#if inStock === null}
		<p class="muted">We couldn’t check our stock, so this includes {RESTOCK_DAYS} days restocking from our supplier in Hong Kong.</p>
	{:else if estimate.includesRestock}
		<p class="muted">We have {inStock.toLocaleString('en-GB')} in stock, so this includes {RESTOCK_DAYS} days restocking from our supplier in Hong Kong.</p>
	{/if}
</div>

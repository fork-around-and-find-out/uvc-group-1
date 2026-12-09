<script lang="ts">
	// How many of a product the warehouse has; null when the warehouse didn't answer
	let { quantity }: { quantity: number | null } = $props();
</script>

{#if quantity === null}
	<span class="pill info">Stock unknown</span>
{:else if quantity > 0}
	<span class="pill ok">{quantity.toLocaleString('en-GB')} in stock</span>
{:else}
	<span class="pill warning">Out of stock</span>
{/if}

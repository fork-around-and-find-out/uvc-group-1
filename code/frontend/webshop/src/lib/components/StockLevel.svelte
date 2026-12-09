<script lang="ts">
	// How many of a product the warehouse has; null when the warehouse couldn't be reached
	let { quantity }: { quantity: number | null } = $props();
</script>

{#if quantity === null}
	<span class="pill info">Stock unknown</span>
{:else}
	<span class="pill {quantity > 0 ? 'ok' : 'warning'}">{quantity.toLocaleString('en-GB')} in stock</span>
{/if}

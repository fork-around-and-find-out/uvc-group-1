<script lang="ts">
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import StockLevel from '#lib/components/StockLevel.svelte';
	import { formatPrice } from '#lib/sampleData.ts';

	// The products come from the webshop-service and their stock from the warehouse-service (see +page.ts)
	let { data } = $props();

	const filters = [
		{ value: 'all', label: 'All products' },
		{ value: 'custom', label: 'Personalise it yourself' },
		{ value: 'ready', label: 'Ready-made designs' }
	];

	let filter = $state('all');
	let visible = $derived(
		data.products.filter((product) => {
			if (filter === 'custom') return product.customizable;
			if (filter === 'ready') return !product.customizable;
			return true;
		})
	);
</script>

<h1>Shop</h1>
<p class="subtitle">Personalised gifts, printed just for you.</p>

<div class="chips" role="group" aria-label="Filters">
	{#each filters as option (option.value)}
		<button
			type="button"
			class="chip"
			class:active={filter === option.value}
			aria-pressed={filter === option.value}
			onclick={() => (filter = option.value)}
		>
			{option.label}
		</button>
	{/each}
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">
		<h2>We couldn’t load the products</h2>
		<p>Please try again in a moment.</p>
	</div>
{:else}
	<div class="products">
		{#each visible as product (product.sku)}
			<a class="card product-card" href="/products/{product.sku}">
				<ProductPreview label={product.customizable ? 'Your text here' : 'Ready-made'} text={product.title} />
				<h3>{product.title}</h3>
				<p class="muted">{product.summary}</p>
				<div class="row">
					<span class="price">{formatPrice(product.priceCents)}</span>
					<StockLevel quantity={data.quantities[product.sku]} />
				</div>
			</a>
		{/each}
	</div>
{/if}

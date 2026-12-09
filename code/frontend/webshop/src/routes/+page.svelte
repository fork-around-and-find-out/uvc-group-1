<script lang="ts">
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import { formatPrice, products } from '#lib/sampleData.ts';

	const filters = [
		{ value: 'all', label: 'All products' },
		{ value: 'custom', label: 'Personalise it yourself' },
		{ value: 'ready', label: 'Ready-made designs' }
	];

	let filter = $state('all');
	let visible = $derived(
		products.filter((product) => {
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

<div class="products">
	{#each visible as product (product.sku)}
		<a class="card product-card" href="/products/{product.sku}">
			<ProductPreview label={product.customizable ? 'Your text here' : 'Ready-made'} text={product.title} />
			<h3>{product.title}</h3>
			<p class="muted">{product.summary}</p>
			<span class="price">{formatPrice(product.priceCents)}</span>
		</a>
	{/each}
</div>

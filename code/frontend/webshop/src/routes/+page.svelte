<script lang="ts">
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import { coloursOf, customizableProducts, sizesOf, type CustomizableProduct } from '#lib/customization.ts';
	import { formatPrice, products } from '#lib/sampleData.ts';

	const filters = [
		{ value: 'all', label: 'All products' },
		{ value: 'custom', label: 'Personalise it yourself' },
		{ value: 'ready', label: 'Ready-made designs' }
	];

	// One card per customizable product (its sizes and colours are chosen on its page), and one per ready-made design
	const customizable = customizableProducts(products);
	const readyMade = products.filter((product) => !product.customizable);

	let filter = $state('all');

	// "from €15.00" when the sizes or colours of a product don't all cost the same
	const priceOf = (product: CustomizableProduct) =>
		product.variants.every((v) => v.product.priceCents === product.priceCents)
			? formatPrice(product.priceCents)
			: `from ${formatPrice(product.priceCents)}`;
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
	{#if filter !== 'ready'}
		{#each customizable as product (product.id)}
			<a class="card product-card" href="/personalise/{product.id}">
				<ProductPreview label="Your text here" text={product.name} />
				<h3>{product.name}</h3>
				<p class="muted">{product.summary}</p>
				<span class="options">{sizesOf(product).join(', ')} · {coloursOf(product).join(', ')}</span>
				<span class="price">{priceOf(product)}</span>
			</a>
		{/each}
	{/if}
	{#if filter !== 'custom'}
		{#each readyMade as product (product.sku)}
			<a class="card product-card" href="/products/{product.sku}">
				<ProductPreview label="Ready-made" text={product.title} />
				<h3>{product.title}</h3>
				<p class="muted">{product.summary}</p>
				<span class="price">{formatPrice(product.priceCents)}</span>
			</a>
		{/each}
	{/if}
</div>

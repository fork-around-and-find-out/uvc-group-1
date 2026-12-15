<script lang="ts">
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import StockLevel from '#lib/components/StockLevel.svelte';
	import { coloursOf, customizableProducts, sizesOf, variantsInOrder, type CustomizableProduct } from '#lib/customization.ts';
	import { formatPrice } from '#lib/sampleData.ts';

	// The products come from the webshop-service and their stock from the warehouse-service (see +page.ts)
	let { data } = $props();

	const filters = [
		{ value: 'all', label: 'All products' },
		{ value: 'custom', label: 'Personalise it yourself' },
		{ value: 'ready', label: 'Ready-made designs' }
	];

	// One card per customizable product (its sizes and colours are chosen on its page), and one per ready-made design
	let customizable = $derived(customizableProducts(data.products));
	let readyMade = $derived(data.products.filter((product) => !product.customizable));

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

{#if data.loadFailed}
	<div class="notice" role="alert">
		<h2>We couldn’t load the products</h2>
		<p>Please try again in a moment.</p>
	</div>
{:else}
	<div class="products">
		{#if filter !== 'ready'}
			{#each customizable as product (product.id)}
				<a class="card product-card" href="/personalise/{product.id}">
					<ProductPreview label="Your text here" text={product.name} />
					<h3>{product.name}</h3>
					<p class="muted">{product.summary}</p>
					<span class="options">{sizesOf(product).join(', ')} · {coloursOf(product).join(', ')}</span>
					<!-- The stock of each size and colour; a product in only one of them shows it like a ready-made design -->
					{#if product.variants.length === 1}
						<div class="row">
							<span class="price">{priceOf(product)}</span>
							<StockLevel quantity={data.quantities[product.variants[0].product.sku] ?? null} />
						</div>
					{:else}
						<span class="price">{priceOf(product)}</span>
						<ul class="variant-stock">
							{#each variantsInOrder(product) as variant (variant.product.sku)}
								<li>
									<span>{variant.size} · {variant.colour}</span>
									<StockLevel quantity={data.quantities[variant.product.sku] ?? null} />
								</li>
							{/each}
						</ul>
					{/if}
				</a>
			{/each}
		{/if}
		{#if filter !== 'custom'}
			{#each readyMade as product (product.sku)}
				<a class="card product-card" href="/products/{product.sku}">
					<ProductPreview label="Ready-made" text={product.title} />
					<h3>{product.title}</h3>
					<p class="muted">{product.summary}</p>
					<div class="row">
						<span class="price">{formatPrice(product.priceCents)}</span>
						<StockLevel quantity={data.quantities[product.sku]} />
					</div>
				</a>
			{/each}
		{/if}
	</div>
{/if}

<script lang="ts">
	import { goto } from '$app/navigation';
	import ProductPreview from '#lib/components/ProductPreview.svelte';
	import RestockNote from '#lib/components/RestockNote.svelte';
	import StockLevel from '#lib/components/StockLevel.svelte';
	import { addToCart, cartQuantityOf } from '#lib/cart.svelte.ts';
	import {
		LETTER_COLOURS,
		MAX_LETTERS,
		coloursOf,
		isLowContrast,
		missingFields,
		readableLetterColoursOn,
		sizesOf,
		variantFor,
		type Field
	} from '#lib/customization.ts';
	import { MAX_QUANTITY, formatPrice } from '#lib/sampleData.ts';
	import { shortageOf } from '#lib/stock.ts';

	let { data } = $props();
	let product = $derived(data.product);

	// Nothing is chosen yet: the customer chooses the size, colour, letters and their colour themselves
	let size = $state('');
	let colour = $state('');
	let text = $state('');
	let textColour = $state('');
	let quantity = $state(1);

	let sizes = $derived(sizesOf(product));
	// Only the colours the product comes in, in the chosen size
	let colours = $derived(coloursOf(product, size));
	let variant = $derived(variantFor(product, size, colour));

	// Every text colour can be chosen; one that may be hard to read on the chosen colour gets a warning,
	// with the colours that would stand out more: "white or light blue"
	let lowContrast = $derived(isLowContrast(colour, textColour));
	let betterTextColours = $derived(
		new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(readableLetterColoursOn(colour).map((c) => c.toLowerCase()))
	);

	// Once the customer has tried to add the product to the cart, the fields still missing are highlighted,
	// each until it is filled in. What they already filled in is kept (US-080).
	let tried = $state(false);
	let missing = $derived(missingFields(product, { size, colour, text, textColour, quantity }));

	// What the warehouse has of the chosen size and colour (null when it didn't answer, or nothing is chosen yet), and
	// how many of that blank are already in the cart, as the checkout counts them. When that's too few for the quantity,
	// the page reassures the customer that it can still be ordered (US-075).
	let inStock = $derived(variant ? (data.quantities[variant.product.sku] ?? null) : null);
	let inCart = $derived(variant ? cartQuantityOf(variant.product.sku) : 0);
	let shortage = $derived(shortageOf(inStock, quantity, inCart));
	const highlighted = (field: Field) => tried && missing.includes(field);

	// Marks a highlighted field as invalid for screen readers and links it to its message (and any other description)
	const problem = (field: Field, description?: string) => ({
		'aria-invalid': highlighted(field),
		'aria-describedby': [description, highlighted(field) ? `${field}-error` : undefined].filter(Boolean).join(' ') || undefined
	});

	// A colour the new size doesn't come in is cleared, so only a combination the catalog offers can be chosen
	function chooseSize(newSize: string) {
		size = newSize;
		if (!coloursOf(product, newSize).includes(colour)) colour = '';
	}

	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		tried = true;
		if (missing.length > 0 || !variant) return;
		addToCart({ product: variant.product, quantity, text: text.trim(), textColour });
		goto('/cart');
	}
</script>

{#snippet error(field: Field, message: string)}
	{#if highlighted(field)}<span id="{field}-error" class="field-error">{message}</span>{/if}
{/snippet}

<p class="breadcrumb"><a href="/">Shop</a> / {product.name}</p>

<div class="grid-2">
	<div class="card large-preview">
		<ProductPreview label="Print preview" text={text || 'Your text here'} />
	</div>

	<div class="card">
		<h1>{product.name}</h1>
		<p class="muted">{product.summary}</p>
		<p class="price">{formatPrice(variant?.product.priceCents ?? product.priceCents)}</p>
		<!-- The stock of the chosen size and colour; out of stock can still be ordered, with a longer delivery time (US-075) -->
		<p>
			{#if variant}
				<StockLevel quantity={data.quantities[variant.product.sku]} />
			{:else}
				<span class="muted">Choose a size and colour to see how many we have in stock.</span>
			{/if}
		</p>

		<!-- novalidate: the page checks the fields itself, so it can highlight every missing one at once -->
		<form {onsubmit} novalidate>
			<div class="field" class:missing={highlighted('size')}>
				<label for="size">Size</label>
				<select id="size" bind:value={() => size, chooseSize} required {...problem('size')}>
					<option value="" disabled>Choose a size</option>
					{#each sizes as option (option)}
						<option>{option}</option>
					{/each}
				</select>
				{@render error('size', 'Choose a size')}
			</div>

			<div class="field" class:missing={highlighted('colour')}>
				<label for="colour">Colour</label>
				<select id="colour" bind:value={colour} required {...problem('colour')}>
					<option value="" disabled>Choose a colour</option>
					{#each colours as option (option)}
						<option>{option}</option>
					{/each}
				</select>
				{@render error('colour', 'Choose a colour')}
			</div>

			<div class="field" class:missing={highlighted('text')}>
				<label for="text">Your text</label>
				<input
					id="text"
					bind:value={text}
					maxlength={MAX_LETTERS}
					required
					placeholder="e.g. Emma’s morning magic"
					{...problem('text', 'letter-count')}
				/>
				<span id="letter-count" class="letter-count">{text.length} / {MAX_LETTERS} letters</span>
				{@render error('text', 'Enter the text to print')}
			</div>

			<div class="field" class:missing={highlighted('textColour')}>
				<label for="textColour">Text colour</label>
				<select id="textColour" bind:value={textColour} required {...problem('textColour', lowContrast ? 'contrast-warning' : undefined)}>
					<option value="" disabled>Choose a text colour</option>
					{#each LETTER_COLOURS as option (option)}
						<option>{option}</option>
					{/each}
				</select>
				{#if lowContrast}
					<!-- Only a warning: the customer can still add it to the cart -->
					<p id="contrast-warning" class="field-warning" role="status">
						{textColour} letters may be hard to read on a {colour.toLowerCase()} {product.name.toLowerCase()}.
						{#if betterTextColours}{betterTextColours[0].toUpperCase() + betterTextColours.slice(1)} would stand out more.{/if}
						You can still order it like this.
					</p>
				{/if}
				{@render error('textColour', 'Choose a text colour')}
			</div>

			<div class="field" class:missing={highlighted('quantity')}>
				<label for="quantity">Quantity</label>
				<input
					id="quantity"
					type="number"
					bind:value={quantity}
					min="1"
					max={MAX_QUANTITY}
					required
					{...problem('quantity', shortage ? 'restock-note' : undefined)}
				/>
				{@render error('quantity', `Choose a quantity from 1 to ${MAX_QUANTITY.toLocaleString('en-GB')}`)}
				<RestockNote {inStock} ordered={quantity} {inCart} />
			</div>

			{#if tried && missing.length > 0}
				<p class="form-error" role="alert">Fill in the highlighted fields to add your {product.name.toLowerCase()} to the cart.</p>
			{/if}
			<button class="btn-primary" type="submit">Add to cart</button>
		</form>
	</div>
</div>

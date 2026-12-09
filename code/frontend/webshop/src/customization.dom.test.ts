// Choosing the size, letters and colours of a customizable product (FR19; US-076 to US-078 and US-080).
// A .dom.test.ts file runs in jsdom (see vite.config.ts), so these tests can type and click on the page like a customer.
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto }));

import { cart, emptyCart } from '#lib/cart.svelte.ts';
import {
	COLOUR_SHADES,
	LETTER_COLOURS,
	MAX_LETTERS,
	MIN_CONTRAST,
	coloursOf,
	contrastRatio,
	customizableProducts,
	letterColoursOn,
	missingFields,
	sizesOf,
	variantFor,
	type Customization
} from '#lib/customization.ts';
import { MAX_QUANTITY, products } from '#lib/sampleData.ts';
import PersonalisePage from './routes/personalise/[product]/+page.svelte';
import { load as loadPersonalise } from './routes/personalise/[product]/+page.ts';
import { load as loadProduct } from './routes/products/[sku]/+page.ts';

const customizable = customizableProducts(products);
const productCalled = (id: string) => customizable.find((p) => p.id === id)!;
const shirt = productCalled('shirt');

beforeEach(() => {
	emptyCart();
	goto.mockClear();
});

describe('Customizable products', () => {
	it('groups the blanks per product, and leaves out the ready-made designs', () => {
		expect(customizable.map((p) => p.name)).toEqual(['Teddy bear', 'Mug', 'Shirt', 'Cushion']);
		expect(customizable.map((p) => p.id)).toEqual(['teddy-bear', 'mug', 'shirt', 'cushion']);
		const skus = customizable.flatMap((p) => p.variants.map((v) => v.product.sku));
		expect(skus).toHaveLength(products.filter((p) => p.customizable).length);
		expect(skus).not.toContain('02-L-W-01'); // the ready-made "Best Boss" mug
	});

	it('offers only the sizes and colours the catalog has for that product', () => {
		expect(sizesOf(shirt)).toEqual(['Medium', 'Large']);
		expect(coloursOf(shirt)).toEqual(['White', 'Black', 'Pink']);
		expect(coloursOf(shirt, 'Medium')).toEqual(['White', 'Black', 'Pink']);
		// The large shirt only comes in white
		expect(coloursOf(shirt, 'Large')).toEqual(['White']);
		// The colour comes from the title: B is Blue for a cushion (06-M-B-00) but Black for a shirt (03-M-B-00)
		expect(coloursOf(productCalled('cushion'))).toEqual(['White', 'Blue']);
		expect(sizesOf(productCalled('teddy-bear'))).toEqual(['Small']);
	});

	it('only offers letter colours that can be read on the product', () => {
		expect(letterColoursOn('White')).toEqual(['Black', 'Blue', 'Pink']);
		// Light blue instead of blue on a black mug or shirt
		expect(letterColoursOn('Black')).toEqual(['White', 'Light blue']);
		expect(letterColoursOn('Pink')).toEqual(['White']);
		expect(letterColoursOn('Blue')).toEqual(['White']);
		// Before a colour is chosen, every letter colour can be picked
		expect(letterColoursOn('')).toEqual(LETTER_COLOURS);
	});

	it('measures contrast like WCAG, and every combination it offers has enough of it', () => {
		expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
		expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21);
		expect(contrastRatio('#1565C0', '#1565C0')).toBe(1);
		// Blue on black falls short of the 4.5 : 1 for text
		expect(contrastRatio(COLOUR_SHADES.Blue, COLOUR_SHADES.Black)).toBeLessThan(MIN_CONTRAST);

		for (const colour of customizable.flatMap((p) => coloursOf(p))) {
			for (const letters of letterColoursOn(colour)) {
				expect(contrastRatio(COLOUR_SHADES[letters], COLOUR_SHADES[colour])).toBeGreaterThanOrEqual(MIN_CONTRAST);
			}
		}
	});

	it('knows the shade of every colour in the catalog, so none skips the contrast check', () => {
		for (const colour of [...customizable.flatMap((p) => coloursOf(p)), ...LETTER_COLOURS]) {
			expect(COLOUR_SHADES[colour], colour).toMatch(/^#[0-9A-F]{6}$/);
		}
	});

	it('finds the blank for a size and colour, and nothing for a combination the catalog does not have', () => {
		expect(variantFor(shirt, 'Large', 'White')?.product.sku).toBe('03-L-W-00');
		expect(variantFor(shirt, 'Medium', 'Pink')?.product.sku).toBe('03-M-P-00');
		expect(variantFor(shirt, 'Large', 'Black')).toBeUndefined();
	});

	it('knows which fields are still missing', () => {
		const complete: Customization = { size: 'Large', colour: 'White', text: 'Best mum', textColour: 'Pink', quantity: 1 };
		expect(missingFields(shirt, complete)).toEqual([]);
		expect(missingFields(shirt, { size: '', colour: '', text: '', textColour: '', quantity: 1 })).toEqual(['size', 'colour', 'text', 'textColour']);

		// Something the product doesn't offer counts as missing too
		expect(missingFields(shirt, { ...complete, size: 'Small' })).toEqual(['size', 'colour']);
		// No large shirt in black, and pink letters can't be read on black
		expect(missingFields(shirt, { ...complete, colour: 'Black' })).toEqual(['colour', 'textColour']);
		expect(missingFields(shirt, { ...complete, size: 'Medium', colour: 'Black', textColour: 'Blue' })).toEqual(['textColour']);
		expect(missingFields(shirt, { ...complete, textColour: 'Gold' })).toEqual(['textColour']);
		// Only spaces, or more letters than fit
		expect(missingFields(shirt, { ...complete, text: '   ' })).toEqual(['text']);
		expect(missingFields(shirt, { ...complete, text: 'x'.repeat(MAX_LETTERS + 1) })).toEqual(['text']);
		expect(missingFields(shirt, { ...complete, text: 'x'.repeat(MAX_LETTERS) })).toEqual([]);
		for (const quantity of [null, undefined, 0, 2.5, MAX_QUANTITY + 1]) {
			expect(missingFields(shirt, { ...complete, quantity })).toEqual(['quantity']);
		}
	});
});

describe('Opening a customizable product', () => {
	it('opens the page of a customizable product, and "Page not found" for an unknown one', () => {
		expect(loadPersonalise({ params: { product: 'shirt' } } as Parameters<typeof loadPersonalise>[0])).toEqual({ product: shirt });
		expect(() => loadPersonalise({ params: { product: 'sofa' } } as Parameters<typeof loadPersonalise>[0])).toThrow(
			expect.objectContaining({ status: 404 })
		);
	});

	it("sends a blank's own address to its product's page", () => {
		expect(() => loadProduct({ params: { sku: '03-M-W-00' } } as Parameters<typeof loadProduct>[0])).toThrow(
			expect.objectContaining({ status: 308, location: '/personalise/shirt' })
		);
		// A ready-made design keeps its own page
		const bossMug = products.find((p) => p.sku === '02-L-W-01')!;
		expect(loadProduct({ params: { sku: '02-L-W-01' } } as Parameters<typeof loadProduct>[0])).toEqual({ product: bossMug });
	});
});

// The page for a customizable product, ready to click and type in
function openPage(product = shirt) {
	const user = userEvent.setup();
	render(PersonalisePage, { props: { data: { product } } });
	const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement & HTMLSelectElement;
	const optionsOf = (select: HTMLSelectElement) => [...select.options].filter((o) => !o.disabled).map((o) => o.value);
	const addToCart = () => user.click(screen.getByRole('button', { name: 'Add to cart' }));
	return { user, field, optionsOf, addToCart };
}

describe('The personalise page', () => {
	it('starts with nothing chosen, and offers only the sizes and colours of that product', async () => {
		const { user, field, optionsOf } = openPage();
		expect(field('Size').value).toBe('');
		expect(field('Colour').value).toBe('');
		expect(field('Text colour').value).toBe('');
		expect(optionsOf(field('Size'))).toEqual(['Medium', 'Large']);
		expect(optionsOf(field('Colour'))).toEqual(['White', 'Black', 'Pink']);
		expect(optionsOf(field('Text colour'))).toEqual(LETTER_COLOURS);

		// The large shirt only comes in white
		await user.selectOptions(field('Size'), 'Large');
		expect(optionsOf(field('Colour'))).toEqual(['White']);
	});

	it('clears a colour the newly chosen size does not come in', async () => {
		const { user, field } = openPage();
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'Black');
		await user.selectOptions(field('Size'), 'Large');
		expect(field('Colour').value).toBe('');
		// It stays cleared, also when going back to a size that comes in black
		await user.selectOptions(field('Size'), 'Medium');
		expect(field('Colour').value).toBe('');

		// A colour the new size does come in stays chosen
		await user.selectOptions(field('Colour'), 'White');
		await user.selectOptions(field('Size'), 'Medium');
		expect(field('Colour').value).toBe('White');
	});

	it('offers only the text colours that can be read on the chosen colour', async () => {
		const { user, field, optionsOf } = openPage(productCalled('mug'));
		await user.selectOptions(field('Size'), 'Large');
		await user.selectOptions(field('Colour'), 'Black');
		expect(optionsOf(field('Text colour'))).toEqual(['White', 'Light blue']);
		await user.selectOptions(field('Colour'), 'White');
		expect(optionsOf(field('Text colour'))).toEqual(['Black', 'Blue', 'Pink']);
	});

	it('clears a text colour that cannot be read on the newly chosen colour', async () => {
		const { user, field } = openPage();
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'White');
		await user.selectOptions(field('Text colour'), 'Blue');
		await user.selectOptions(field('Colour'), 'Black');
		expect(field('Text colour').value).toBe('');
		// It stays cleared, also when going back to white
		await user.selectOptions(field('Colour'), 'White');
		expect(field('Text colour').value).toBe('');

		// White letters can be read on black and on pink, so they stay chosen
		await user.selectOptions(field('Colour'), 'Black');
		await user.selectOptions(field('Text colour'), 'White');
		await user.selectOptions(field('Colour'), 'Pink');
		expect(field('Text colour').value).toBe('White');
	});

	it('shows the maximum number of letters while typing, and no more can be entered', async () => {
		const { user, field } = openPage();
		const counter = () => screen.getByText(/letters$/).textContent;
		expect(counter()).toBe(`0 / ${MAX_LETTERS} letters`);
		expect(field('Your text')).toHaveProperty('maxLength', MAX_LETTERS);
		expect(field('Your text').getAttribute('aria-describedby')).toBe('letter-count');

		await user.type(field('Your text'), 'Best mum');
		expect(counter()).toBe(`8 / ${MAX_LETTERS} letters`);

		await user.type(field('Your text'), ' and the best dad in the whole world');
		expect(field('Your text').value).toHaveLength(MAX_LETTERS);
		expect(field('Your text').value).toBe('Best mum and the best dad in t');
		expect(counter()).toBe(`${MAX_LETTERS} / ${MAX_LETTERS} letters`);
	});

	it('does not add the product to the cart while fields are missing, and highlights them', async () => {
		const { field, addToCart } = openPage();
		await addToCart();

		expect(cart).toHaveLength(0);
		expect(goto).not.toHaveBeenCalled();
		expect(screen.getByRole('alert').textContent).toContain('Fill in the highlighted fields');
		for (const label of ['Size', 'Colour', 'Your text', 'Text colour']) {
			expect(field(label).getAttribute('aria-invalid')).toBe('true');
			expect(field(label).closest('.field')!.classList).toContain('missing');
		}
		// Each missing field says what to do, and is linked to that message
		expect(screen.getByText('Choose a size', { selector: '.field-error' }).id).toBe('size-error');
		expect(field('Size').getAttribute('aria-describedby')).toBe('size-error');
		expect(field('Your text').getAttribute('aria-describedby')).toBe('letter-count text-error');
		// The quantity (1) is filled in
		expect(field('Quantity').getAttribute('aria-invalid')).toBe('false');
	});

	it('does not highlight anything before the customer tries to add the product', () => {
		const { field } = openPage();
		expect(screen.queryByRole('alert')).toBeNull();
		for (const label of ['Size', 'Colour', 'Your text', 'Text colour']) expect(field(label).getAttribute('aria-invalid')).toBe('false');
	});

	it('keeps what was filled in, and stops highlighting each field once it is filled in', async () => {
		const { user, field, addToCart } = openPage();
		await user.selectOptions(field('Size'), 'Large');
		await user.type(field('Your text'), 'Best mum');
		await addToCart();

		expect(cart).toHaveLength(0);
		expect(field('Size').value).toBe('Large');
		expect(field('Your text').value).toBe('Best mum');
		expect(field('Size').getAttribute('aria-invalid')).toBe('false');
		expect(field('Colour').getAttribute('aria-invalid')).toBe('true');

		await user.selectOptions(field('Colour'), 'White');
		expect(field('Colour').getAttribute('aria-invalid')).toBe('false');
		expect(field('Text colour').getAttribute('aria-invalid')).toBe('true');
	});

	it('counts text of only spaces, and an emptied quantity, as missing', async () => {
		const { user, field, addToCart } = openPage();
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'Pink');
		await user.selectOptions(field('Text colour'), 'White');
		await user.type(field('Your text'), '   ');
		await user.clear(field('Quantity'));
		await addToCart();

		expect(cart).toHaveLength(0);
		expect(field('Your text').getAttribute('aria-invalid')).toBe('true');
		expect(field('Quantity').getAttribute('aria-invalid')).toBe('true');
		expect(screen.getByText('Choose a quantity from 1 to 10,000')).toBeTruthy();
	});

	it('adds the chosen blank with its letters and text colour to the cart once everything is filled in', async () => {
		const { user, field, addToCart } = openPage();
		await user.selectOptions(field('Size'), 'Large');
		await user.selectOptions(field('Colour'), 'White');
		await user.type(field('Your text'), 'Best mum');
		await user.selectOptions(field('Text colour'), 'Pink');
		await user.clear(field('Quantity'));
		await user.type(field('Quantity'), '3');
		await addToCart();

		expect(cart).toHaveLength(1);
		expect(cart[0].product.sku).toBe('03-L-W-00');
		expect(cart[0]).toMatchObject({ quantity: 3, text: 'Best mum', textColour: 'Pink' });
		expect(goto).toHaveBeenCalledWith('/cart');
		expect(screen.queryByRole('alert')).toBeNull();
	});
});

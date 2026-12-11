// Personalising a customizable product on its page (FR19; US-076 to US-078 and US-080), clicking and typing like
// a customer. A .dom.test.ts file runs in jsdom (see vite.config.ts). The rules and the loads are tested in
// customization.test.ts.
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto }));

import { addToCart, cart, emptyCart } from '#lib/cart.svelte.ts';
import { LETTER_COLOURS, MAX_LETTERS, customizableProducts, type CustomizableProduct } from '#lib/customization.ts';
import PersonalisePage from './routes/personalise/[product]/+page.svelte';
import { bySku, catalog } from './catalog.fixture.ts';

const productCalled = (id: string) => customizableProducts(catalog).find((p) => p.id === id)!;
const shirt = productCalled('shirt');
// What the warehouse has of each shirt: no large white ones
const shirtStock = { '03-M-W-00': 134, '03-L-W-00': 0, '03-M-B-00': 50000, '03-M-P-00': 436 };

beforeEach(() => {
	emptyCart();
	goto.mockClear();
});

// The note that reassures the customer that a product can still be ordered when the warehouse has too few; null when there is none
const restockNote = () => document.getElementById('restock-note')?.textContent!.replace(/\s+/g, ' ').trim() ?? null;

// The page for a customizable product, ready to click and type in
function openPage(product: CustomizableProduct = shirt, quantities: Record<string, number | null> = shirtStock) {
	const user = userEvent.setup();
	render(PersonalisePage, { props: { data: { product, quantities } } });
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

	it('offers every text colour on every colour of the product', async () => {
		const { user, field, optionsOf } = openPage(productCalled('mug'), {});
		await user.selectOptions(field('Size'), 'Large');
		for (const colour of ['Black', 'White']) {
			await user.selectOptions(field('Colour'), colour);
			expect(optionsOf(field('Text colour'))).toEqual(LETTER_COLOURS);
		}
	});

	it('warns when the letters may be hard to read on the chosen colour, and keeps the text colour', async () => {
		const { user, field } = openPage();
		const warning = () => document.getElementById('contrast-warning');
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'White');
		await user.selectOptions(field('Text colour'), 'Blue');
		expect(warning()).toBeNull();

		// Blue letters on a black shirt: the text colour stays chosen, with a warning that suggests better ones
		await user.selectOptions(field('Colour'), 'Black');
		expect(field('Text colour').value).toBe('Blue');
		expect(warning()!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
			'Blue letters may be hard to read on a black shirt. White or light blue would stand out more. You can still order it like this.'
		);
		expect(field('Text colour').getAttribute('aria-describedby')).toBe('contrast-warning');
		// A warning, not a missing field
		expect(field('Text colour').getAttribute('aria-invalid')).toBe('false');

		await user.selectOptions(field('Text colour'), 'Light blue');
		expect(warning()).toBeNull();
		expect(field('Text colour').getAttribute('aria-describedby')).toBeNull();
	});

	it('still adds letters that may be hard to read to the cart', async () => {
		const { user, field, addToCart } = openPage();
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'Black');
		await user.type(field('Your text'), 'Best mum');
		await user.selectOptions(field('Text colour'), 'Blue');
		expect(document.getElementById('contrast-warning')).not.toBeNull();
		await addToCart();

		expect(cart).toHaveLength(1);
		expect(cart[0]).toMatchObject({ product: { sku: '03-M-B-00' }, text: 'Best mum', textColour: 'Blue' });
		expect(goto).toHaveBeenCalledWith('/cart');
		expect(screen.queryByRole('alert')).toBeNull();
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
		expect(screen.getByText('Choose a quantity from 1 to 100,000')).toBeTruthy();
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

	it('shows the stock of the chosen size and colour', async () => {
		const { user, field } = openPage();
		expect(screen.getByText(/Choose a size and colour to see how many we have in stock/)).toBeTruthy();

		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'White');
		expect(screen.getByText('134 in stock')).toBeTruthy();
		await user.selectOptions(field('Colour'), 'Black');
		expect(screen.getByText('50,000 in stock')).toBeTruthy();
	});

	it('still lets the customer order a size and colour that is out of stock, and says so', async () => {
		const { user, field, addToCart } = openPage();
		await user.selectOptions(field('Size'), 'Large');
		await user.selectOptions(field('Colour'), 'White');
		expect(screen.getByText('Out of stock')).toBeTruthy();
		expect(restockNote()).toBe(
			'Out of stock right now, but you can still order it. We’ll restock it for you, so it will take a little longer to arrive. You’ll see the delivery date at checkout.'
		);
		expect(field('Quantity').getAttribute('aria-describedby')).toBe('restock-note');

		await user.type(field('Your text'), 'Best mum');
		await user.selectOptions(field('Text colour'), 'Black');
		await addToCart();
		expect(cart.map((item) => item.product.sku)).toEqual(['03-L-W-00']);
	});

	it('shows the stock as unknown when the warehouse did not answer, without a restock note', async () => {
		const { user, field } = openPage(shirt, { '03-M-W-00': null, '03-L-W-00': null, '03-M-B-00': null, '03-M-P-00': null });
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'Pink');
		expect(screen.getByText('Stock unknown')).toBeTruthy();
		await user.clear(field('Quantity'));
		await user.type(field('Quantity'), '5000');
		expect(restockNote()).toBeNull();
	});

	it('reassures the customer when they order more of the chosen size and colour than the warehouse has', async () => {
		const { user, field } = openPage();
		// Nothing to say before a size and colour are chosen
		await user.clear(field('Quantity'));
		await user.type(field('Quantity'), '200');
		expect(restockNote()).toBeNull();

		// 134 medium white shirts
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'White');
		expect(restockNote()).toBe(
			'We have 134 in stock, so we’ll restock the rest for you. Your order will take a little longer to arrive. You’ll see the delivery date at checkout.'
		);
		expect(field('Quantity').getAttribute('aria-describedby')).toBe('restock-note');
		// 50,000 medium black ones
		await user.selectOptions(field('Colour'), 'Black');
		expect(restockNote()).toBeNull();
		expect(field('Quantity').getAttribute('aria-describedby')).toBeNull();

		await user.selectOptions(field('Colour'), 'White');
		await user.clear(field('Quantity'));
		await user.type(field('Quantity'), '134');
		expect(restockNote()).toBeNull();
	});

	it('counts the same size and colour already in the cart, as the checkout does', async () => {
		addToCart({ product: bySku('03-M-W-00'), quantity: 100, text: 'Team Northstar', textColour: 'Black' });
		const { user, field } = openPage();
		await user.selectOptions(field('Size'), 'Medium');
		await user.selectOptions(field('Colour'), 'White');
		await user.clear(field('Quantity'));
		await user.type(field('Quantity'), '50');
		expect(restockNote()).toContain('We have 134 in stock and there are already 100 in your cart');
		// The white shirts in the cart don't count for a black one
		await user.selectOptions(field('Colour'), 'Black');
		expect(restockNote()).toBeNull();
	});
});

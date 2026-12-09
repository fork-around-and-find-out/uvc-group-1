// The rules for customizable products (FR19; US-076 to US-078 and US-080), and loading their pages from the backend.
// The page itself, clicked and typed in like a customer, is tested in customization.dom.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '#lib/api.ts';
import {
	COLOUR_SHADES,
	LETTER_COLOURS,
	MAX_LETTERS,
	MIN_CONTRAST,
	coloursOf,
	contrastRatio,
	customizableIdOf,
	customizableProducts,
	letterColoursOn,
	missingFields,
	sizesOf,
	stockOverview,
	variantFor,
	type Customization
} from '#lib/customization.ts';
import { MAX_QUANTITY } from '#lib/sampleData.ts';
import { load as loadPersonalise } from './routes/personalise/[product]/+page.ts';
import { load as loadProduct } from './routes/products/[sku]/+page.ts';
import { bySku, catalog } from './catalog.fixture.ts';
import { answerStatus, answerWith, fakeGateway, unreachable } from './gateway.fixture.ts';

// The products as the webshop-service returns them
const products = catalog;
const customizable = customizableProducts(products);
const productCalled = (id: string) => customizable.find((p) => p.id === id)!;
const shirt = productCalled('shirt');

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

describe('The stock of a customizable product, for the shop', () => {
	const shirtStock = (quantities: (number | null)[]) =>
		stockOverview(shirt, Object.fromEntries(shirt.variants.map((v, i) => [v.product.sku, quantities[i]])));

	it('says whether all, some or none of its sizes and colours are in stock', () => {
		expect(shirtStock([5, 1, 300, 2])).toBe('in stock');
		expect(shirtStock([5, 0, 300, 2])).toBe('partly in stock');
		expect(shirtStock([0, 0, 0, 0])).toBe('out of stock');
	});

	it('is unknown when the warehouse did not answer', () => {
		expect(shirtStock([null, null, null, null])).toBe('unknown');
		expect(stockOverview(shirt, {})).toBe('unknown');
	});
});

// What the warehouse has: all medium shirts, no large ones, and an item the webshop doesn't sell
const warehouseStock = [
	{ sku: '03-M-W-00', quantity: 134, threshold: 50 },
	{ sku: '03-M-B-00', quantity: 50000, threshold: 1000 },
	{ sku: '03-M-P-00', quantity: 436, threshold: 100 },
	{ sku: 'WH-ITEM-001', quantity: 25, threshold: 10 }
];

const openPersonalise = (product: string, fetch: typeof globalThis.fetch) =>
	loadPersonalise({ params: { product }, fetch } as unknown as Parameters<typeof loadPersonalise>[0]);
const openProduct = (sku: string, fetch: typeof globalThis.fetch) =>
	loadProduct({ params: { sku }, fetch } as unknown as Parameters<typeof loadProduct>[0]);

describe('Opening a customizable product', () => {
	// The loads log what went wrong; keep that out of the test output
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => vi.restoreAllMocks());

	it('gets the products from the webshop-service and the stock of each size and colour from the warehouse', async () => {
		const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': answerWith(warehouseStock) });
		const { product, quantities } = await openPersonalise('shirt', fetch);
		expect(fetch).toHaveBeenCalledWith(`${API_URL}/webshop/products`);
		expect(fetch).toHaveBeenCalledWith(`${API_URL}/warehouse/stock`, { signal: expect.any(AbortSignal) });
		expect(product).toEqual(shirt);
		// The large white shirt isn't in the warehouse's list, so it has none
		expect(quantities).toEqual({ '03-M-W-00': 134, '03-L-W-00': 0, '03-M-B-00': 50000, '03-M-P-00': 436 });
	});

	it('shows the stock as unknown when the warehouse cannot be reached', async () => {
		for (const warehouse of [answerStatus(502), unreachable]) {
			const fetch = fakeGateway({ '/webshop/products': answerWith(products), '/warehouse/stock': warehouse });
			const { product, quantities } = await openPersonalise('shirt', fetch);
			expect(product).toEqual(shirt);
			expect(Object.values(quantities)).toEqual([null, null, null, null]);
		}
	});

	it('shows "Page not found" for an unknown product, and "Something went wrong" when the products cannot be loaded', async () => {
		const answers = { '/webshop/products': answerWith(products), '/warehouse/stock': answerWith(warehouseStock) };
		await expect(openPersonalise('sofa', fakeGateway(answers))).rejects.toMatchObject({ status: 404 });
		for (const webshop of [answerStatus(502), unreachable]) {
			await expect(openPersonalise('shirt', fakeGateway({ ...answers, '/webshop/products': webshop }))).rejects.toMatchObject({ status: 503 });
		}
	});

	it("sends a blank's own address to its product's page", async () => {
		expect(customizableIdOf(bySku('03-M-W-00'))).toBe('shirt');
		expect(customizableIdOf(bySku('01-S-P-00'))).toBe('teddy-bear');
		const fetch = fakeGateway({ '/webshop/products/03-M-W-00': answerWith(bySku('03-M-W-00')) });
		await expect(openProduct('03-M-W-00', fetch)).rejects.toMatchObject({ status: 308, location: '/personalise/shirt' });
	});
});

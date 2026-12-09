// Customizable products (FR19; US-076 to US-078 and US-080). Every blank in the catalog is one size and colour of
// a product, with its own SKU (type-size-colour-design, e.g. 03-M-W-00 is a medium white shirt). The webshop groups
// the blanks per product, e.g. one "Shirt" for all blank shirts, so the customer chooses the size and colour from
// those the catalog offers, and then the letters and their colour.
import { MAX_QUANTITY, type Product } from './sampleData.ts';

// The most letters that can be printed on a product (US-077); the same for every product for now
export const MAX_LETTERS = 30;

// The colours the letters can be printed in. Every one can be chosen on every product; the page warns when they
// may be hard to read on it (see isLowContrast).
export const LETTER_COLOURS = ['Black', 'White', 'Blue', 'Light blue', 'Pink'];

// The shade of each colour, of the blanks and of the letters, to check whether the letters can be read well.
// Our own estimates until PRINTZ and the supplier give the exact colours.
export const COLOUR_SHADES: Record<string, string> = {
	White: '#FFFFFF',
	Black: '#1A1A1A',
	Blue: '#1565C0',
	'Light blue': '#81D4FA',
	Pink: '#D81B60'
};

// Below this contrast between the letters and the product the page warns that they may be hard to read: WCAG's
// 4.5 : 1 for text. The 3 : 1 for large text wouldn't warn about blue letters on a black mug, which are hard to read.
export const MIN_CONTRAST = 4.5;

// How light a colour looks, from 0 (black) to 1 (white): WCAG's relative luminance
function luminance(hex: string) {
	const [r, g, b] = [1, 3, 5]
		.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
		.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG's contrast ratio between two shades: from 1 (the same) to 21 (black on white)
export function contrastRatio(a: string, b: string) {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (lighter + 0.05) / (darker + 0.05);
}

// Whether letters of this colour may be hard to read on a product of that colour, e.g. Blue on a black mug.
// It's only a warning: the customer can still order it. False while either colour isn't chosen yet, or for a
// colour without a known shade.
export function isLowContrast(productColour: string, textColour: string) {
	const background = COLOUR_SHADES[productColour];
	const letters = COLOUR_SHADES[textColour];
	return Boolean(background && letters) && contrastRatio(letters, background) < MIN_CONTRAST;
}

// The letter colours that can be read well on a product of this colour, to suggest with the warning,
// e.g. White and Light blue on a black mug
export function readableLetterColoursOn(productColour: string): string[] {
	return LETTER_COLOURS.filter((letters) => !isLowContrast(productColour, letters));
}

// Sizes are listed in this order; any other size comes after them
const SIZE_ORDER = ['Small', 'Medium', 'Large'];

// One blank: a product in one size and colour
export interface Variant {
	size: string;
	colour: string;
	product: Product;
}

export interface CustomizableProduct {
	// Used in the URL: /personalise/teddy-bear
	id: string;
	name: string;
	summary: string;
	// The lowest price of its blanks
	priceCents: number;
	variants: Variant[];
}

// What a blank is, from its SKU and its title "Shirt · Medium · White"
function describeBlank(product: Product) {
	const [type, sizeCode, colourCode] = product.sku.split('-');
	const parts = product.title.split(' · ');
	if (parts.length === 3) return { type, name: parts[0], size: parts[1], colour: parts[2] };
	// A title in another form: the size and colour codes from the SKU
	return { type, name: product.title, size: sizeCode, colour: colourCode };
}

// The id of the customizable product a blank belongs to, used in its URL: "teddy-bear" for "Teddy bear · Small · Pink"
export function customizableIdOf(blank: Product) {
	return describeBlank(blank).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// The customizable products: the blanks grouped by the product type at the start of their SKU
export function customizableProducts(products: Product[]): CustomizableProduct[] {
	const byType = new Map<string, CustomizableProduct>();
	for (const product of products.filter((p) => p.customizable)) {
		const { type, name, size, colour } = describeBlank(product);
		const group = byType.get(type) ?? { id: customizableIdOf(product), name, summary: product.summary, priceCents: product.priceCents, variants: [] };
		group.priceCents = Math.min(group.priceCents, product.priceCents);
		group.variants.push({ size, colour, product });
		byType.set(type, group);
	}
	return [...byType.values()];
}

// How much of a customizable product the warehouse has over all its sizes and colours, for the shop
// (`quantities` per SKU, null when the warehouse didn't answer). The stock of one size and colour is on the product's page.
export type StockOverview = 'unknown' | 'in stock' | 'partly in stock' | 'out of stock';

export function stockOverview(product: CustomizableProduct, quantities: Record<string, number | null>): StockOverview {
	const counts = product.variants.map((v) => quantities[v.product.sku] ?? null);
	if (counts.some((count) => count === null)) return 'unknown';
	const inStock = counts.filter((count) => count! > 0).length;
	if (inStock === counts.length) return 'in stock';
	return inStock === 0 ? 'out of stock' : 'partly in stock';
}

// The sizes a product comes in, smallest first
export function sizesOf(product: CustomizableProduct): string[] {
	const rank = (size: string) => (SIZE_ORDER.includes(size) ? SIZE_ORDER.indexOf(size) : SIZE_ORDER.length);
	const sizes = [...new Set(product.variants.map((v) => v.size))];
	return sizes.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

// The colours a product comes in, in the chosen size; every colour it comes in when no size is chosen yet
export function coloursOf(product: CustomizableProduct, size = ''): string[] {
	return [...new Set(product.variants.filter((v) => !size || v.size === size).map((v) => v.colour))];
}

// The blank in the chosen size and colour; undefined when the product doesn't come in that combination
export function variantFor(product: CustomizableProduct, size: string, colour: string): Variant | undefined {
	return product.variants.find((v) => v.size === size && v.colour === colour);
}

// What the customer chose; empty strings for what isn't chosen yet
export interface Customization {
	size: string;
	colour: string;
	text: string;
	textColour: string;
	// null or undefined while the quantity field is empty
	quantity: number | null | undefined;
}

export type Field = keyof Customization;

// The fields that still have to be filled in, or hold something the product doesn't offer (B1).
// The product can only be added to the cart when there are none.
export function missingFields(product: CustomizableProduct, choice: Customization): Field[] {
	const missing: Field[] = [];
	if (!sizesOf(product).includes(choice.size)) missing.push('size');
	if (!coloursOf(product, choice.size).includes(choice.colour)) missing.push('colour');
	if (choice.text.trim() === '' || choice.text.length > MAX_LETTERS) missing.push('text');
	// Any letter colour on any product colour, also one that may be hard to read
	if (!LETTER_COLOURS.includes(choice.textColour)) missing.push('textColour');
	const { quantity } = choice;
	if (!Number.isInteger(quantity) || quantity! < 1 || quantity! > MAX_QUANTITY) missing.push('quantity');
	return missing;
}

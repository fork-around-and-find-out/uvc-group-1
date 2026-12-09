import { error } from '@sveltejs/kit';
import { customizableProducts } from '#lib/customization.ts';
import { products } from '#lib/sampleData.ts';

// Finds the customizable product for /personalise/shirt, with all its blanks; an unknown product shows "Page not found"
export function load({ params }) {
	const product = customizableProducts(products).find((p) => p.id === params.product);
	if (!product) error(404, 'Product not found');
	return { product };
}

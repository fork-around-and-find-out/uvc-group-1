import { error } from '@sveltejs/kit';
import { products } from '#lib/sampleData.ts';

// Finds the product for /products/02-L-W-00; an unknown SKU shows the "Page not found" page
export function load({ params }) {
	const product = products.find((p) => p.sku === params.sku);
	if (!product) error(404, 'Product not found');
	return { product };
}

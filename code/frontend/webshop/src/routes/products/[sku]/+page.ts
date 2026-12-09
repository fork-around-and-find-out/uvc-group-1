import { error, redirect } from '@sveltejs/kit';
import { customizableProductOf } from '#lib/customization.ts';
import { products } from '#lib/sampleData.ts';

// Finds the ready-made product for /products/02-L-W-01; an unknown SKU shows the "Page not found" page.
// A blank (e.g. /products/02-L-W-00) goes to its product's page (/personalise/mug), where the size and colour are chosen.
export function load({ params }) {
	const product = products.find((p) => p.sku === params.sku);
	if (!product) error(404, 'Product not found');
	if (product.customizable) redirect(308, `/personalise/${customizableProductOf(products, product.sku)!.id}`);
	return { product };
}

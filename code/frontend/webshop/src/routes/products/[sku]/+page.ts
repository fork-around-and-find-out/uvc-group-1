import { error, redirect } from '@sveltejs/kit';
import { getProduct, getStockQuantity, stockOrUnknown } from '#lib/api.ts';
import { customizableIdOf } from '#lib/customization.ts';
import type { Product } from '#lib/sampleData.ts';

// Gets the ready-made product for /products/02-L-W-01 from the webshop-service and its stock from the
// warehouse-service, both through the API gateway and at the same time.
// An unknown SKU shows the "Page not found" page; a webshop-service that can't be reached "Something went wrong".
// A blank (e.g. /products/02-L-W-00) goes to its product's page (/personalise/mug), where the size and colour are chosen.
export async function load({ params, fetch }) {
	// null when the warehouse can't be reached; the page then shows "Stock unknown"
	const stockRequest = stockOrUnknown(getStockQuantity(params.sku, fetch));
	let product: Product | null;
	try {
		product = await getProduct(params.sku, fetch);
	} catch (err) {
		console.error('Could not load the product:', err);
		error(503, 'The product could not be loaded');
	}
	if (!product) error(404, 'Product not found');
	if (product.customizable) redirect(308, `/personalise/${customizableIdOf(product)}`);
	return { product, quantity: await stockRequest };
}

import { error } from '@sveltejs/kit';
import { getProducts, getStockQuantities, stockOrUnknown } from '#lib/api.ts';
import { customizableProducts, type CustomizableProduct } from '#lib/customization.ts';

interface PersonaliseData {
	product: CustomizableProduct;
	// What the warehouse has of each of its blanks, by SKU; null when the warehouse couldn't be reached
	quantities: Record<string, number | null>;
}

// Gets the customizable product for /personalise/shirt, with all its blanks, from the webshop-service, and their
// stock from the warehouse-service, both through the API gateway and at the same time.
// An unknown product shows the "Page not found" page; a webshop-service that can't be reached "Something went wrong".
export async function load({ params, fetch }): Promise<PersonaliseData> {
	const stockRequest = stockOrUnknown(getStockQuantities(fetch));
	let product: CustomizableProduct | undefined;
	try {
		product = customizableProducts(await getProducts(fetch)).find((p) => p.id === params.product);
	} catch (err) {
		console.error('Could not load the product:', err);
		error(503, 'The product could not be loaded');
	}
	if (!product) error(404, 'Product not found');
	const quantityOf = await stockRequest;
	const quantities = Object.fromEntries(product.variants.map((v) => [v.product.sku, quantityOf ? quantityOf(v.product.sku) : null]));
	return { product, quantities };
}

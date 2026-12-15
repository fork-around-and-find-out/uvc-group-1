import { getProducts, getStockQuantities, stockOrUnknown } from '#lib/api.ts';
import type { Product } from '#lib/sampleData.ts';

interface ShopData {
	products: Product[];
	// What the warehouse has of each product, by SKU; null when the warehouse couldn't be reached
	quantities: Record<string, number | null>;
	loadFailed: boolean;
}

// The shop lists the products from the webshop-service and the stock from the warehouse-service,
// both fetched through the API gateway at the same time.
// When the products can't be loaded the page still opens and says so.
export async function load({ fetch }): Promise<ShopData> {
	const stockRequest = stockOrUnknown(getStockQuantities(fetch));
	try {
		const products = await getProducts(fetch);
		const quantityOf = await stockRequest;
		const quantities = Object.fromEntries(products.map((p) => [p.sku, quantityOf ? quantityOf(p.sku) : null]));
		return { products, quantities, loadFailed: false };
	} catch (err) {
		console.error('Could not load the products:', err);
		return { products: [], quantities: {}, loadFailed: true };
	}
}

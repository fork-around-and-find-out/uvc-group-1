import { getStockQuantities, stockOrUnknown } from '#lib/api.ts';

// When the checkout opens it asks the warehouse-service (through the API gateway) how many of each product
// it has, to estimate each product's delivery time. stockOf is null when the warehouse doesn't answer:
// the page still opens, and its estimates include restocking.
export async function load({ fetch }) {
	return { stockOf: await stockOrUnknown(getStockQuantities(fetch)) };
}

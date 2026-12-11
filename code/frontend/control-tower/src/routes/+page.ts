import { loadSalesTrends } from '#lib/salesTrends.ts';
import type { PageLoad } from './$types';

// The sales summary comes from the webshop service through the API gateway
export const load: PageLoad = ({ fetch }) => loadSalesTrends(fetch);

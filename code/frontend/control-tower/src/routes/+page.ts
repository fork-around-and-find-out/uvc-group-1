import { loadSalesTrends, parsePeriod } from '#lib/salesTrends.ts';
import type { PageLoad } from './$types';

// The sales trends come from the webshop service through the API gateway; ?period= picks the period
export const load: PageLoad = ({ fetch, url }) => loadSalesTrends(fetch, parsePeriod(url.searchParams.get('period')));

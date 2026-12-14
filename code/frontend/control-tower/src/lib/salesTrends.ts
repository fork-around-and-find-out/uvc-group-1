// Sales summary per product from the webshop service, read through the API gateway (US-031).
// The webshop service calculates it from its orders; this file only loads and formats it.

// The gateway; set VITE_API_URL to reach it somewhere else than on this machine
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
export const SALES_TRENDS_URL = `${API_URL}/webshop/reports/sales-trends`;

// The units sold in one period, and the average per week or per month
export interface PeriodSales {
	total: number;
	average: number;
}

// Selling more, less or the same per week in the last 4 weeks than on average over the last 12 months;
// 'too-few' when it sold too little to tell, 'none' when it didn't sell at all
export type Trend = 'up' | 'down' | 'flat' | 'too-few' | 'none';

// One product as GET /webshop/reports/sales-trends returns it
export interface ProductSales {
	sku: string;
	title: string;
	last4Weeks: PeriodSales;
	last3Months: PeriodSales;
	last12Months: PeriodSales;
	trend: Trend;
	// When it was last ordered (US-032); null when it didn't sell in the last 12 months
	lastSoldAt: string | null;
}

export interface SalesTrends {
	// When the summary was calculated, and the first moment each period counts
	to: string;
	from: { last4Weeks: string; last3Months: string; last12Months: string };
	// Every product, most sold in the last 12 months first
	products: ProductSales[];
}

// The three period columns of the table, in order, with the unit of their average
export const PERIODS: { key: 'last4Weeks' | 'last3Months' | 'last12Months'; label: string; per: string }[] = [
	{ key: 'last4Weeks', label: 'Last 4 weeks', per: 'wk' },
	{ key: 'last3Months', label: 'Last 3 months', per: 'mo' },
	{ key: 'last12Months', label: 'Last 12 months', per: 'mo' }
];

// How many products the dashboard shows before "Show all"
export const TOP_PRODUCTS = 5;

// The trend as an arrow, a word and a pill colour: colour is never the only signal. Without a trend there is no arrow
export const TREND_LABELS: Record<Trend, { arrow: string; text: string; tone: string }> = {
	up: { arrow: '↑', text: 'Up', tone: 'ok' },
	down: { arrow: '↓', text: 'Down', tone: 'danger' },
	flat: { arrow: '→', text: 'Steady', tone: 'neutral' },
	'too-few': { arrow: '', text: 'Too few sales', tone: 'neutral' },
	none: { arrow: '', text: 'No sales', tone: 'neutral' }
};

// What the dashboard gets to show: the summary, or why it could not be loaded
export interface SalesTrendsResult {
	trends: SalesTrends | null;
	error: string | null;
}

// Loads the summary. Never throws: when the webshop service (or the gateway) cannot be reached,
// the dashboard still opens and shows the error instead of the table.
export async function loadSalesTrends(fetch: typeof globalThis.fetch): Promise<SalesTrendsResult> {
	try {
		const response = await fetch(SALES_TRENDS_URL);
		if (!response.ok) {
			return { trends: null, error: `The webshop service answered with status ${response.status}.` };
		}
		const body: { data: SalesTrends } = await response.json();
		return { trends: body.data, error: null };
	} catch {
		return { trends: null, error: 'The webshop service could not be reached.' };
	}
}

// Totals as whole numbers, averages with 1 decimal: 1234 → "1,234", 2.75 → "2.8", 3 → "3.0"
export const formatTotal = (units: number) => Math.round(units).toLocaleString('en-GB');
export const formatAverage = (units: number) =>
	units.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

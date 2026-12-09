// Sales trends per product from the webshop service, read through the API gateway (US-031).
// The webshop service calculates them from its orders; this file only loads and formats them.

// The gateway; set VITE_API_URL to reach it somewhere else than on this machine
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
export const SALES_TRENDS_URL = `${API_URL}/webshop/reports/sales-trends`;

export type SalesPeriod = '4w' | '3m' | '12m';

// The period picker; the first one is shown when none is chosen
export const PERIODS: { value: SalesPeriod; label: string }[] = [
	{ value: '4w', label: 'Last 4 weeks' },
	{ value: '3m', label: 'Last 3 months' },
	{ value: '12m', label: 'Last 12 months' }
];

export const VIEWS = [
	{ value: 'week', label: 'Per week' },
	{ value: 'month', label: 'Per month' }
];

// One product as GET /webshop/reports/sales-trends returns it
export interface ProductSales {
	sku: string;
	title: string;
	totalUnits: number;
	// Units sold in each week of `weeks` and each month of `months`, in the same order
	perWeek: number[];
	perMonth: number[];
}

export interface SalesTrends {
	period: SalesPeriod;
	// First day counted, e.g. "2026-11-16"
	from: string;
	// The Monday each week starts on, e.g. "2026-11-16"
	weeks: string[];
	// e.g. "2026-11"
	months: string[];
	// Every product, best sellers first
	products: ProductSales[];
}

// What the dashboard gets to show: the trends, or why they could not be loaded
export interface SalesTrendsResult {
	period: SalesPeriod;
	trends: SalesTrends | null;
	error: string | null;
}

// "?period=3m" → "3m"; anything else → the last 4 weeks
export const parsePeriod = (value: string | null): SalesPeriod =>
	PERIODS.find((option) => option.value === value)?.value ?? PERIODS[0].value;

// Loads the trends for one period. Never throws: when the webshop service (or the gateway) cannot be
// reached, the dashboard still opens and shows the error instead of the table.
export async function loadSalesTrends(fetch: typeof globalThis.fetch, period: SalesPeriod): Promise<SalesTrendsResult> {
	try {
		const response = await fetch(`${SALES_TRENDS_URL}?period=${period}`);
		if (!response.ok) {
			return { period, trends: null, error: `The webshop service answered with status ${response.status}.` };
		}
		const body: { data: SalesTrends } = await response.json();
		return { period, trends: body.data, error: null };
	} catch {
		return { period, trends: null, error: 'The webshop service could not be reached.' };
	}
}

// "2026-11-16" → "16 Nov"
export const weekLabel = (monday: string) =>
	new Date(`${monday}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// "2026-11" → "Nov 2026"
export const monthLabel = (month: string) =>
	new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

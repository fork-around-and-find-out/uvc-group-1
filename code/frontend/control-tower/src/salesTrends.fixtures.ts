// The sales summary as GET /webshop/reports/sales-trends returns it, for the tests
import type { ProductSales, SalesTrends, SalesTrendsResult } from '#lib/salesTrends.ts';

const zero = { total: 0, average: 0 };

// 9 more products that sold too little for a trend, so there are 12 in all: more than the top 5 the dashboard shows
const smallSellers: ProductSales[] = Array.from({ length: 9 }, (_, i) => ({
	sku: `0${i + 4}-S-W-00`,
	title: `Small seller ${i + 1}`,
	last4Weeks: zero,
	last3Months: zero,
	last12Months: { total: 9 - i, average: Math.round(((9 - i) / 12) * 10) / 10 },
	trend: 'too-few',
	// Last sold i + 1 months ago: 9 Nov, 9 Oct, ...
	lastSoldAt: new Date(Date.UTC(2026, 10 - i, 9, 12)).toISOString()
}));

export const trends: SalesTrends = {
	to: '2026-12-09T12:00:00.000Z',
	from: {
		last4Weeks: '2026-11-11T12:00:00.000Z',
		last3Months: '2026-09-09T12:00:00.000Z',
		last12Months: '2025-12-09T12:00:00.000Z'
	},
	products: [
		{
			sku: '02-L-W-01',
			title: '"Best Boss" mug',
			last4Weeks: { total: 30, average: 7.5 },
			last3Months: { total: 36, average: 12 },
			last12Months: { total: 1234, average: 102.8 },
			trend: 'up',
			lastSoldAt: '2026-12-08T09:00:00.000Z'
		},
		{
			sku: '03-M-B-01',
			title: '"Give Me Chocolate" shirt',
			last4Weeks: { total: 8, average: 2 },
			last3Months: { total: 30, average: 10 },
			last12Months: { total: 520, average: 43.3 },
			trend: 'down',
			lastSoldAt: '2026-08-01T09:00:00.000Z'
		},
		...smallSellers,
		{
			sku: '01-S-P-00',
			title: 'Teddy bear · Small · Pink',
			last4Weeks: zero,
			last3Months: zero,
			last12Months: zero,
			trend: 'none',
			lastSoldAt: null
		}
	]
};

export const loaded: SalesTrendsResult = { trends, error: null };

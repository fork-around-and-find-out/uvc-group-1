// The sales summary as GET /webshop/reports/sales-trends returns it, for the tests
import type { SalesTrends, SalesTrendsResult } from '#lib/salesTrends.ts';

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
			last4Weeks: { total: 11, average: 2.8 },
			last3Months: { total: 36, average: 12 },
			last12Months: { total: 1234, average: 102.8 }
		},
		{
			sku: '03-M-B-01',
			title: '"Give Me Chocolate" shirt',
			last4Weeks: { total: 8, average: 2 },
			last3Months: { total: 30, average: 10 },
			last12Months: { total: 95, average: 7.9 }
		},
		{
			sku: '01-S-P-00',
			title: 'Teddy bear · Small · Pink',
			last4Weeks: { total: 0, average: 0 },
			last3Months: { total: 0, average: 0 },
			last12Months: { total: 0, average: 0 }
		}
	]
};

export const loaded: SalesTrendsResult = { trends, error: null };

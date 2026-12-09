// Sales trends as GET /webshop/reports/sales-trends?period=4w returns them, for the tests
import type { SalesTrends, SalesTrendsResult } from '#lib/salesTrends.ts';

export const trends: SalesTrends = {
	period: '4w',
	from: '2026-11-16',
	weeks: ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'],
	months: ['2026-11', '2026-12'],
	products: [
		{ sku: '02-L-W-01', title: '"Best Boss" mug', totalUnits: 12, perWeek: [3, 3, 0, 6], perMonth: [6, 6] },
		{ sku: '03-M-B-01', title: '"Give Me Chocolate" shirt', totalUnits: 11, perWeek: [5, 4, 2, 0], perMonth: [9, 2] },
		{ sku: '01-S-P-00', title: 'Teddy bear · Small · Pink', totalUnits: 0, perWeek: [0, 0, 0, 0], perMonth: [0, 0] }
	]
};

export const loaded: SalesTrendsResult = { period: '4w', trends, error: null };

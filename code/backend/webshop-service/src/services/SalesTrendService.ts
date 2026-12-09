import { prisma } from '../lib/prisma.js';
import { calculateSalesTrends, periodStart, type SalesPeriod } from '../lib/salesTrends.js';

// US-031 (#164): sales trends per product, calculated from the orders every time they are asked for
export class SalesTrendService {
  async get(period: SalesPeriod, now: Date = new Date()) {
    const [products, parts] = await Promise.all([
      prisma.product.findMany({ select: { sku: true, title: true } }),
      prisma.orderPart.findMany({
        where: { order: { createdAt: { gte: periodStart(period, now), lte: now } } },
        select: { sku: true, quantity: true, order: { select: { createdAt: true } } },
      }),
    ]);
    const sold = parts.map(({ sku, quantity, order }) => ({ sku, quantity, orderedAt: order.createdAt }));
    return calculateSalesTrends(period, products, sold, now);
  }
}

export const salesTrendService = new SalesTrendService();

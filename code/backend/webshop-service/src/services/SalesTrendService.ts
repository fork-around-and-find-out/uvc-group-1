import { prisma } from '../lib/prisma.js';
import { calculateSalesTrends, monthsBefore } from '../lib/salesTrends.js';

// US-031 (#164): the sales summary per product, calculated from the orders every time it is asked for
export class SalesTrendService {
  async get(now: Date = new Date()) {
    const [products, parts] = await Promise.all([
      prisma.product.findMany({ select: { sku: true, title: true } }),
      // Only the orders of the longest period, the last 12 months
      prisma.orderPart.findMany({
        where: { order: { createdAt: { gte: monthsBefore(now, 12), lte: now } } },
        select: { sku: true, quantity: true, order: { select: { createdAt: true } } },
      }),
    ]);
    const sold = parts.map(({ sku, quantity, order }) => ({ sku, quantity, orderedAt: order.createdAt }));
    return calculateSalesTrends(products, sold, now);
  }
}

export const salesTrendService = new SalesTrendService();

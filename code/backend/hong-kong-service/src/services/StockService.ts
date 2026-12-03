import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { PaginationQuery } from '../validation/schemas.js';

export class StockService {
  // Get all stock items
  async getAll(pagination: PaginationQuery) {
    return prisma.stock.findMany({
      orderBy: { sku: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });
  }

  // Get one stock item by its SKU
  async getBySku(sku: string) {
    const item = await prisma.stock.findUnique({
      where: { sku: sku },
    });

    if (!item) {
      throw new HttpError(404, 'Stock item not found');
    }

    return item;
  }
}

export const stockService = new StockService();

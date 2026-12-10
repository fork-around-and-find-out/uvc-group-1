import { prisma } from '../lib/prisma.js';
import type { CreatePurchaseOrderUpdateInput, PaginationQuery } from '../validation/schema.js';

export class PurchaseOrderUpdateService {
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.purchaseOrderUpdate.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async create(input: CreatePurchaseOrderUpdateInput) {
    return prisma.purchaseOrderUpdate.create({ data: input });
  }
}

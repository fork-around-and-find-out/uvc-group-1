import { prisma } from '../lib/prisma.js';
import type { CreatePurchaseOrderExceptionInput, PaginationQuery } from '../validation/schema.js';

export class PurchaseOrderExceptionService {
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.purchaseOrderException.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async create(input: CreatePurchaseOrderExceptionInput) {
    return prisma.purchaseOrderException.create({ data: input });
  }
}

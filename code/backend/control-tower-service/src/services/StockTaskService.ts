import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateStockTaskInput, PaginationQuery } from '../validation/schemas.js';

// The warehouse ends every purchase order at this status
const RECEIVED_STATUS = 'Received';

// Tasks about products whose stock went to or below their re-order threshold
export class StockTaskService {
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.stockTask.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  // One open task per product: while it has one, that task is sent back instead of a new one
  // The task gets the newest purchase order of the product that isn't received yet
  async create({ sku, quantity, threshold }: CreateStockTaskInput) {
    const open = await prisma.stockTask.findUnique({ where: { sku } });
    if (open) return { task: open, created: false };

    const purchaseOrder = await prisma.purchaseOrder.findFirst({
      where: { sku, OR: [{ status: null }, { status: { not: RECEIVED_STATUS } }] },
      orderBy: { id: 'desc' },
    });
    const task = await prisma.stockTask.create({
      data: { sku, quantity, threshold, purchaseOrderId: purchaseOrder?.id ?? null },
    });
    return { task, created: true };
  }

  // Resolving a task in the Control Tower removes it. Then the deleted task is sent back
  async delete(id: number) {
    const task = await prisma.stockTask.findUnique({ where: { id } });
    if (!task) throw new HttpError(404, 'Stock task not found');
    return prisma.stockTask.delete({ where: { id } });
  }
}
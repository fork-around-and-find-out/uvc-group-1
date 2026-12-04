import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderDefectInput, UpdateOrderDefectInput } from '../validation/schemas.js';
import { hasLabel } from './OrderStatusService.js';

// Labels of the defects with their own rules. The seed creates the first three;
// "Return" is created the first time a customer returns an order (FR28)
export const ORDER_DEFECT = {
  damaged: 'damaged',
  notReceived: 'not received',
  incorrectQuantity: 'incorrect quantity',
  return: 'return',
} as const;

export class OrderDefectService {
  async getAll() {
    return prisma.orderDefect.findMany({ orderBy: { id: 'asc' } });
  }

  async getById(id: number) {
    const defect = await prisma.orderDefect.findUnique({ where: { id } });
    if (!defect) throw new HttpError(404, 'Order defect not found');
    return defect;
  }

  async create(input: CreateOrderDefectInput) {
    await this.checkLabelFree(input.label);
    return prisma.orderDefect.create({ data: input });
  }

  async update(id: number, input: UpdateOrderDefectInput) {
    await this.getById(id);
    if (input.label) await this.checkLabelFree(input.label, id);
    return prisma.orderDefect.update({ where: { id }, data: input });
  }

  // Returns are stored as order reports with this defect, so each one is linked to an order part and its SKU
  async getOrCreateReturn() {
    const defects = await this.getAll();
    return defects.find((defect) => hasLabel(defect, ORDER_DEFECT.return))
      ?? prisma.orderDefect.create({ data: { label: 'Return' } });
  }

  // Reports are checked against defects by label, so two defects can't share one
  private async checkLabelFree(label: string, exceptId?: number) {
    const defects = await this.getAll();
    if (defects.some((defect) => defect.id !== exceptId && hasLabel(defect, label.toLowerCase()))) {
      throw new HttpError(409, 'An order defect with this label already exists');
    }
  }
}

export const orderDefectService = new OrderDefectService();

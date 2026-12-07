import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderDefectInput, UpdateOrderDefectInput } from '../validation/schemas.js';
import { hasLabel } from './OrderStatusService.js';

// Labels of the defects with their own rules; "Return" holds the parts of a returned order (FR28).
// The team fixed these four: the seed creates them and they can't be edited, because reports and returns find them by label.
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
    const defect = await this.getById(id);
    if (hasLabel(defect, ...Object.values(ORDER_DEFECT))) {
      throw new HttpError(409, `The order defect "${defect.label}" is part of the order flow and can't be changed`);
    }
    if (input.label) await this.checkLabelFree(input.label, id);
    return prisma.orderDefect.update({ where: { id }, data: input });
  }

  // The defect with this label; the seed creates all four.
  // Returns are stored as order reports with the "Return" defect, so each one is linked to an order part and its SKU
  async getByLabel(label: (typeof ORDER_DEFECT)[keyof typeof ORDER_DEFECT]) {
    const defects = await this.getAll();
    const defect = defects.find((candidate) => hasLabel(candidate, label));
    if (!defect) throw new Error(`Order defect "${label}" is missing from the database; run the seed`);
    return defect;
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

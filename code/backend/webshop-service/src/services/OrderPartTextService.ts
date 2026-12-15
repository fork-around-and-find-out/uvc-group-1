import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderPartTextInput, UpdateOrderPartTextInput } from '../validation/schemas.js';
import { orderPartService } from './OrderPartService.js';

export class OrderPartTextService {
  async getById(id: number) {
    const text = await prisma.orderPartText.findUnique({ where: { id } });
    if (!text) throw new HttpError(404, 'Order part text not found');
    return text;
  }

  // FR19: the letters, colour and size printed on a customized part; one text per part
  async create(input: CreateOrderPartTextInput) {
    const part = await orderPartService.getCustomizable(input.orderPartId);
    if (part.orderPartText) throw new HttpError(409, 'This order part already has a text');
    return prisma.orderPartText.create({ data: input });
  }

  async update(id: number, input: UpdateOrderPartTextInput) {
    await this.getById(id);
    return prisma.orderPartText.update({ where: { id }, data: input });
  }
}

export const orderPartTextService = new OrderPartTextService();

import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateImageInput, UpdateImageInput } from '../validation/schemas.js';
import { orderPartService } from './OrderPartService.js';

export class ImageService {
  async getById(id: number) {
    const image = await prisma.image.findUnique({ where: { id } });
    if (!image) throw new HttpError(404, 'Image not found');
    return image;
  }

  // The customer's own image printed on a customized part (FR19, FR35); one image per part
  async create(input: CreateImageInput) {
    const part = await orderPartService.getCustomizable(input.orderPartId);
    if (part.image) throw new HttpError(409, 'This order part already has an image');
    return prisma.image.create({ data: input });
  }

  async update(id: number, input: UpdateImageInput) {
    await this.getById(id);
    return prisma.image.update({ where: { id }, data: input });
  }
}

export const imageService = new ImageService();

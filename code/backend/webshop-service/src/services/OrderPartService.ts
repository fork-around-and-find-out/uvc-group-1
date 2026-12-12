import type { OrderPartInclude } from '../generated/prisma/models.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderPartInput, UpdateOrderPartInput } from '../validation/schemas.js';
import { deliveryService } from './DeliveryService.js';
import { orderTrackingService } from './OrderTrackingService.js';
import { productService } from './ProductService.js';

const partDetails = {
  product: true,
  orderPartText: true,
  image: true,
  orderReports: { include: { orderDefect: true } },
} satisfies OrderPartInclude;

export class OrderPartService {
  async getById(id: number) {
    const part = await prisma.orderPart.findUnique({ where: { id }, include: partDetails });
    if (!part) throw new HttpError(404, 'Order part not found');
    return part;
  }

  // A part that can get a text and image (FR19); pre-made products (FR57) can't
  async getCustomizable(id: number) {
    const part = await this.getById(id);
    if (!part.product.customizable) {
      throw new HttpError(400, `${part.sku} is a pre-made product and can't be customized`);
    }
    return part;
  }

  // FR27: an order can hold any number of parts, customized (FR19) or pre-made (FR57)
  async create(input: CreateOrderPartInput) {
    const order = await prisma.order.findUnique({ where: { id: input.orderId } });
    if (!order) throw new HttpError(404, 'Order not found');
    await productService.findBySku(input.sku);

    const part = await prisma.orderPart.create({ data: input });
    await this.moveOrderDelivery(part);
    return this.getById(part.id);
  }

  async update(id: number, input: UpdateOrderPartInput) {
    const part = await this.getById(id);
    if (input.sku) {
      const product = await productService.findBySku(input.sku);
      if (!product.customizable && (part.orderPartText || part.image)) {
        throw new HttpError(400, `${input.sku} is a pre-made product and can't replace a customized one`);
      }
    }

    const updated = await prisma.orderPart.update({ where: { id }, data: input });
    await this.moveOrderDelivery(updated);
    return this.getById(id);
  }

  // An order arrives when its slowest product does (US-082), so a later estimate for this part moves the order's date.
  // No delay email: the date moves while the order is being put together, not after a delay. The Control Tower gets
  // the new date, as the webshop reads it back from there.
  private async moveOrderDelivery({ orderId, sku, quantity }: { orderId: number; sku: string; quantity: number }) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { estimatedDelivery: true } });
    const { estimatedDelivery } = await deliveryService.estimate(sku, quantity);
    if (order?.estimatedDelivery && order.estimatedDelivery >= estimatedDelivery) return;
    await prisma.order.update({ where: { id: orderId }, data: { estimatedDelivery } });
    await orderTrackingService.reportExpectedDelivery(orderId, estimatedDelivery);
  }
}

export const orderPartService = new OrderPartService();

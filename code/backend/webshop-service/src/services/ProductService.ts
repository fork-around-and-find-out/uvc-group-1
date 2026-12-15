import type { Product } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { PaginationQuery } from '../validation/schemas.js';
import { deliveryService } from './DeliveryService.js';
import type { StockLevel } from './StockService.js';

export type ProductType = 'customizable' | 'pre-made';
export type UpdateProductInput = Partial<Omit<Product, 'sku'>>;

// US-073: "low stock" at or below the warehouse's reorder threshold
const stockStatus = (stock: StockLevel | null) => {
  if (!stock) return 'unknown';
  if (stock.quantity <= 0) return 'out of stock';
  if (stock.threshold !== null && stock.quantity <= stock.threshold) return 'low stock';
  return 'in stock';
};

export class ProductService {
  // FR57: customizable blanks and pre-made products, each with its stock level (FR24) and delivery time (FR23)
  async getAll({ limit, offset, type }: PaginationQuery & { type?: ProductType }) {
    const products = await prisma.product.findMany({
      where: type ? { customizable: type === 'customizable' } : {},
      orderBy: { sku: 'asc' },
      take: limit,
      skip: offset,
    });
    return Promise.all(products.map((product) => this.withAvailability(product, 1)));
  }

  // The delivery time depends on how many are ordered: more than the warehouse has means restocking first
  async getBySku(sku: string, quantity: number) {
    return this.withAvailability(await this.findBySku(sku), quantity);
  }

  // The product without stock and delivery time, for other services
  async findBySku(sku: string) {
    const product = await prisma.product.findUnique({ where: { sku } });
    if (!product) throw new HttpError(404, 'Product not found');
    return product;
  }

  // The route's schema checks the title (NFR9) and summary (NFR10) lengths
  async create(input: Product) {
    if (await prisma.product.findUnique({ where: { sku: input.sku } })) {
      throw new HttpError(409, 'A product with this SKU already exists');
    }
    return this.withAvailability(await prisma.product.create({ data: input }), 1);
  }

  async update(sku: string, input: UpdateProductInput) {
    await this.findBySku(sku);
    return this.withAvailability(await prisma.product.update({ where: { sku }, data: input }), 1);
  }

  private async withAvailability(product: Product, quantity: number) {
    const { stock, ...delivery } = await deliveryService.estimate(product.sku, quantity);
    return {
      ...product,
      stock: { quantity: stock?.quantity ?? null, status: stockStatus(stock) },
      delivery: { quantity, ...delivery },
    };
  }
}

export const productService = new ProductService();

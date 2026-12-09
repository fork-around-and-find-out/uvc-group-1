import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type {
  CreateOrderInput,
  UpdateOrderInput,
  CreateStatusChangeInput,
  UpdateStatusChangeInput,
  CreateOrganizationInput,
  UpdateOrganizationInput,
  PaginationQuery,
} from '../validation/schemas.js';

export class OrderService {
  // --- Orders ---

  async getAllOrders({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.order.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getOrderById(id: number) {
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) throw new HttpError(404, 'Order not found');
    return order;
  }

  async createOrder(input: CreateOrderInput) {
    await this.getOrganizationById(input.currentOwner);
    return prisma.order.create({
      data: { ...input, estimatedDeliveryTime: new Date(input.estimatedDeliveryTime) },
    });
  }

  async updateOrder(id: number, input: UpdateOrderInput) {
    await this.getOrderById(id);
    if (input.currentOwner !== undefined) await this.getOrganizationById(input.currentOwner);
    return prisma.order.update({
      where: { id },
      data: {
        ...input,
        estimatedDeliveryTime: input.estimatedDeliveryTime ? new Date(input.estimatedDeliveryTime) : undefined,
      },
    });
  }

  // --- Status changes ---

  async getAllStatusChanges({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.statusChange.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getStatusChangeById(id: number) {
    const statusChange = await prisma.statusChange.findUnique({ where: { id } });
    if (!statusChange) throw new HttpError(404, 'Status change not found');
    return statusChange;
  }

  // The organization that reports a status change is the one handling the order now,
  // so it becomes the order's current owner if it was not already
  async createStatusChange(input: CreateStatusChangeInput) {
    const order = await this.getOrderById(input.orderId);
    const { id: author } = await this.getOrganizationByName(input.author);
    const data = { ...input, author };
    if (order.currentOwner === author) {
      return prisma.statusChange.create({ data });
    }
    const [statusChange] = await prisma.$transaction([
      prisma.statusChange.create({ data }),
      prisma.order.update({ where: { id: input.orderId }, data: { currentOwner: author } }),
    ]);
    return statusChange;
  }

  async updateStatusChange(id: number, input: UpdateStatusChangeInput) {
    await this.getStatusChangeById(id);
    if (input.orderId !== undefined) await this.getOrderById(input.orderId);
    const author = input.author !== undefined ? (await this.getOrganizationByName(input.author)).id : undefined;
    return prisma.statusChange.update({ where: { id }, data: { ...input, author } });
  }

  // --- Organizations ---

  async getAllOrganizations({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.organization.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getOrganizationById(id: number) {
    const organization = await prisma.organization.findUnique({ where: { id } });
    if (!organization) throw new HttpError(404, 'Organization not found');
    return organization;
  }

  // Names are matched exactly, case included: "DHL", not "dhl"
  async getOrganizationByName(name: string) {
    const organization = await prisma.organization.findUnique({ where: { name } });
    if (!organization) throw new HttpError(404, `Organization '${name}' not found`);
    return organization;
  }

  // Names identify organizations to other services, so two may not share one
  private async assertNameAvailable(name: string, exceptId?: number) {
    const existing = await prisma.organization.findUnique({ where: { name } });
    if (existing && existing.id !== exceptId) {
      throw new HttpError(409, `An organization named '${name}' already exists`);
    }
  }

  async createOrganization(input: CreateOrganizationInput) {
    await this.assertNameAvailable(input.name);
    return prisma.organization.create({ data: input });
  }

  async updateOrganization(id: number, input: UpdateOrganizationInput) {
    await this.getOrganizationById(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    return prisma.organization.update({ where: { id }, data: input });
  }
}

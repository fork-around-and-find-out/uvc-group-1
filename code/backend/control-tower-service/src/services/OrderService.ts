import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { TaskService } from './TaskService.js';
import type {
  CreateOrderInput,
  UpdateOrderInput,
  CreateStatusChangeInput,
  UpdateStatusChangeInput,
  CreateOrganizationInput,
  UpdateOrganizationInput,
  PaginationQuery,
} from '../validation/schemas.js';

const taskService = new TaskService();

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

  async createStatusChange({ delayDays, author, ...input }: CreateStatusChangeInput) {
    const order = await this.getOrderById(input.orderId);
    const organization = await this.getOrganizationByName(author);

    if (delayDays) {
      // New expected delivery = previous expected delivery + the delay
      const estimatedDeliveryTime = new Date(order.estimatedDeliveryTime);
      estimatedDeliveryTime.setDate(estimatedDeliveryTime.getDate() + delayDays);
      await prisma.order.update({ where: { id: input.orderId }, data: { estimatedDeliveryTime } });

      // A delay also goes on the task list, so staff know who to contact
      await taskService.create({
        orderId: input.orderId,
        description: `${organization.name} reported a delay of ${delayDays} days`,
        action: 'CONTACT',
      });
    }

    return prisma.statusChange.create({ data: { ...input, author: organization.id } });
  }

  async updateStatusChange(id: number, input: UpdateStatusChangeInput) {
    await this.getStatusChangeById(id);
    if (input.orderId !== undefined) await this.getOrderById(input.orderId);
    if (input.author !== undefined) await this.getOrganizationById(input.author);
    return prisma.statusChange.update({ where: { id }, data: input });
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

  async getOrganizationByName(name: string) {
    const organization = await prisma.organization.findFirst({ where: { name } });
    if (!organization) throw new HttpError(404, 'Organization not found');
    return organization;
  }

  async createOrganization(input: CreateOrganizationInput) {
    return prisma.organization.create({ data: input });
  }

  async updateOrganization(id: number, input: UpdateOrganizationInput) {
    await this.getOrganizationById(id);
    return prisma.organization.update({ where: { id }, data: input });
  }
}
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { DelayService } from './DelayService.js';
import { PICKING_STATUS, RETURN_REQUESTED_STATUS, TaskService } from './TaskService.js';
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
const delayService = new DelayService();
// What the warehouse and PRINTZ call a delay. It doesn't say why, so it isn't shown as the reason
const DELAYED_STATUS = 'Delayed';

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
    if (input.id !== undefined && await prisma.order.findUnique({ where: { id: input.id } })) {
      throw new HttpError(409, 'An order with this id already exists');
    }
    const owner = input.currentOwner !== undefined
      ? await this.getOrganizationById(input.currentOwner)
      : await this.getOrganizationByName('Webshop');
    return prisma.order.create({
      data: { ...input, currentOwner: owner.id, estimatedDeliveryTime: new Date(input.estimatedDeliveryTime) },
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

  // The order takes on the new status; a delay also moves its expected delivery (DelayService).
  // withCustomer: the service says that the customer has the order now
  // note: what staff need to know, e.g. why the customer returns the order; it goes into the task, not the history
  async createStatusChange({ delayDays, withCustomer, note, author, ...input }: CreateStatusChangeInput) {
    await this.getOrderById(input.orderId);
    const organization = await this.getOrganizationByName(author);

    // Both or neither are saved, so the order's status and owner always match its last status change
    const [statusChange] = await prisma.$transaction([
      prisma.statusChange.create({ data: { ...input, author: organization.id } }),
      prisma.order.update({
        where: { id: input.orderId },
        data: { status: input.newStatus, currentOwner: organization.id },
      }),
    ]);

    if (delayDays) {
      const reason = input.newStatus === DELAYED_STATUS ? null : input.newStatus;
      await delayService.add(input.orderId, { author: organization.name, days: delayDays, reason });
    }
    if (withCustomer) await taskService.removeDelayTasks(input.orderId);
    // Not on the arrival of its purchase order: that stock goes to the order that has waited the longest
    if (input.newStatus === PICKING_STATUS) await taskService.removeRestockTasks(input.orderId);
    // FR28: a return request becomes a task for the staff (#247)
    if (input.newStatus === RETURN_REQUESTED_STATUS) await taskService.addReturnTask(input.orderId, note);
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
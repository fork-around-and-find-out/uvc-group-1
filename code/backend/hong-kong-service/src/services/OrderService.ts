import { prisma } from '../lib/prisma.js';
import { calculateExpectedArrival, cetTimestamp } from '../lib/dates.js';
import { HttpError } from '../middleware/errorHandling.js';
import { CreateOrderInput, OrderExceptionInput, OrderFilterQuery, PaginationQuery } from '../validation/schemas.js';
import { statusUpdateService } from './StatusUpdateService.js';

// The last status of a Hong Kong order; only then does DHL get the order
const LAST_STATUS = 'Ready for pickup';

export class OrderService {
  // Get all orders, each with its status
  async getAll(pagination: PaginationQuery, filter: OrderFilterQuery = {}) {
    return prisma.order.findMany({
      where: { gfuOrderId: filter.gfuOrderId },
      include: { status: true },
      orderBy: { id: 'asc' },
      skip: pagination.offset,
      take: pagination.limit,
    });
  }

  // Get one order with its status
  async getById(id: number) {
    const order = await prisma.order.findUnique({
      where: { id: id },
      include: { status: true },
    });

    if (!order) {
      throw new HttpError(404, 'Order not found');
    }

    return order;
  }

  // Create a new order
  async create(input: CreateOrderInput) {
    const existingOrder = await prisma.order.findUnique({
      where: { gfuOrderId: input.gfuOrderId },
    });

    if (existingOrder) {
      throw new HttpError(409, 'An order with this GFU order id already exists');
    }

    await this.checkStatusExists(input.statusId);

    const stock = await prisma.stock.findUnique({
      where: { sku: input.sku },
    });

    if (!stock) {
      throw new HttpError(404, 'SKU not found');
    }

    const requestedDate = new Date(input.requestedDate);
    const order = await prisma.order.create({
      data: { ...input, requestedDate: requestedDate, expectedArrival: calculateExpectedArrival(requestedDate, 0) },
      include: { status: true },
    });
    // Not awaited, so Hong Kong answers straight away and the status is sent in the background
    statusUpdateService.report(order.gfuOrderId, order.status.label, order.status.delay, order.expectedArrival);
    return order;
  }

  // Change the status of an order. A delay can come with it: the days are added
  // to the delay already reported and the expected arrival is worked out again
  async changeStatus(id: number, statusId: number, delayDays = 0) {
    const existingOrder = await this.getById(id);
    this.checkNotWithDhl(existingOrder);
    await this.checkStatusExists(statusId);
    const totalDelay = existingOrder.delayDays + delayDays;

    const order = await prisma.order.update({
      where: { id: id },
      data: {
        statusId: statusId,
        delayDays: totalDelay,
        expectedArrival: calculateExpectedArrival(existingOrder.requestedDate, totalDelay),
      },
      include: { status: true },
    });
    // Not awaited, so Hong Kong answers straight away and the status and its delay are sent in the background
    const reported = statusUpdateService.report(order.gfuOrderId, order.status.label, delayDays, order.expectedArrival);
    // Only when the order moves into the last status, so choosing it twice doesn't create two DHL orders
    if (order.status.label === LAST_STATUS && existingOrder.status.label !== LAST_STATUS) {
      // Whether the shipment is fragile comes from its SKU
      const stock = await prisma.stock.findUnique({ where: { sku: order.sku }, select: { fragile: true } });
      // After the status is sent: DHL reports its own status to the Control Tower, which has to come last
      reported.then(() => statusUpdateService.passToDhl(order.gfuOrderId, order.quantity, stock?.fragile ?? false));
    }
    return order;
  }

  // Hong Kong reports an exception: save it and add its delay to the order, so the expected arrival moves too
  async reportException(id: number, input: OrderExceptionInput) {
    const existingOrder = await this.getById(id);
    this.checkNotWithDhl(existingOrder);

    const exception = await prisma.orderException.create({
      data: { orderId: id, ...input, reportedAt: cetTimestamp() },
    });

    const delayDays = existingOrder.delayDays + input.delayDays;
    const order = await prisma.order.update({
      where: { id: id },
      data: { delayDays: delayDays, expectedArrival: calculateExpectedArrival(existingOrder.requestedDate, delayDays) },
    });
    // Not awaited, so Hong Kong answers straight away and the exception is sent in the background
    statusUpdateService.reportException(order.gfuOrderId, exception, order.expectedArrival);

    return exception;
  }

  // Once an order is ready for pickup, DHL has it: Hong Kong can't change it anymore,
  // just like the Control Tower refuses it, so both always show the same status
  checkNotWithDhl(order: { status: { label: string } }) {
    if (order.status.label === LAST_STATUS) {
      throw new HttpError(409, 'This order is ready for pickup, so DHL has it and it can no longer be changed');
    }
  }

  // Get all order statuses
  async getStatuses() {
    return prisma.orderStatus.findMany({
      orderBy: { id: 'asc' },
    });
  }

  // Throws a 404 error if the status does not exist
  async checkStatusExists(statusId: number) {
    const status = await prisma.orderStatus.findUnique({
      where: { id: statusId },
    });

    if (!status) {
      throw new HttpError(404, 'Status not found');
    }
  }
}

export const orderService = new OrderService();

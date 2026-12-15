import type { OrderReportInclude } from '../generated/prisma/models.js';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrderReportInput, PaginationQuery, UpdateOrderReportInput } from '../validation/schemas.js';
import { formatDate } from './DeliveryService.js';
import { notificationService } from './NotificationService.js';
import { ORDER_DEFECT, orderDefectService } from './OrderDefectService.js';
import { ORDER_STATUS, hasLabel, orderStatusService } from './OrderStatusService.js';
import { orderTrackingService } from './OrderTrackingService.js';
import { orderSyncService } from './OrderSyncService.js';

// The report with its defect, the part's SKU, and the order's customer type, which decides the priority
const reportDetails = {
  orderDefect: true,
  orderPart: {
    include: { order: { select: { id: true, customerType: true, customer: { select: { id: true, username: true, type: true } } } } },
  },
} satisfies OrderReportInclude;

// Reports on B2B orders are priority (A4) and handled before B2C reports (B5). The order's own type counts: the one
// its customer had when it was placed (US-007).
const withPriority = <T extends { orderPart: { order: { customerType: string } } }>(report: T) => ({
  ...report,
  priority: report.orderPart.order.customerType === 'B2B',
});

const reportKey = (orderPartId: number, orderDefectId: number) => ({
  orderPartId_orderDefectId: { orderPartId, orderDefectId },
});

export class OrderReportService {
  // B5: B2B reports first ('B2B' sorts before 'B2C'), then in the order they came in
  async getAll({ limit, offset }: PaginationQuery) {
    const reports = await prisma.orderReport.findMany({
      include: reportDetails,
      orderBy: [{ orderPart: { order: { customerType: 'asc' } } }, { orderPartId: 'asc' }, { orderDefectId: 'asc' }],
      take: limit,
      skip: offset,
    });
    return reports.map(withPriority);
  }

  async getByKey(orderPartId: number, orderDefectId: number) {
    const report = await prisma.orderReport.findUnique({ where: reportKey(orderPartId, orderDefectId), include: reportDetails });
    if (!report) throw new HttpError(404, 'Order report not found');
    return withPriority(report);
  }

  // FR26: report a part of a shipped order as damaged, not received or delivered in the wrong quantity
  async create(input: CreateOrderReportInput) {
    const part = await prisma.orderPart.findUnique({
      where: { id: input.orderPartId },
      include: { order: { include: { status: true } } },
    });
    if (!part) throw new HttpError(404, 'Order part not found');
    const defect = await orderDefectService.getById(input.orderDefectId);
    // Whether it is in transit or delivered by now comes from DHL, its expected delivery from the Control Tower
    const [order] = await orderSyncService.bringUpToDate([part.order]);

    if (hasLabel(defect, ORDER_DEFECT.return)) {
      throw new HttpError(400, 'Returns are requested with POST /orders/:id/return');
    }
    // B2: once the customer confirmed receipt, problems are handled as a return
    if (hasLabel(order.status, ORDER_STATUS.received)) {
      throw new HttpError(409, 'This order was confirmed as received; problems found afterwards are handled as a return');
    }
    if (!hasLabel(order.status, ORDER_STATUS.inTransit, ORDER_STATUS.delivered, ORDER_STATUS.issueReported)) {
      throw new HttpError(409, `Problems can only be reported on orders in transit or delivered; this order is "${order.status.label}"`);
    }
    // B3 / E1: "Not Received" only once DHL delivered the order or its expected delivery date has passed
    const overdue = order.estimatedDelivery !== null && order.estimatedDelivery < new Date();
    if (hasLabel(defect, ORDER_DEFECT.notReceived) && !hasLabel(order.status, ORDER_STATUS.delivered) && !overdue) {
      const expected = order.estimatedDelivery ? ` and expected on ${formatDate(order.estimatedDelivery)}` : '';
      throw new HttpError(409, `This order can't be reported as not received yet: it is "${order.status.label}"${expected}`);
    }
    // B4 / E2: damage and wrong quantities need a description that says how many products are affected
    if (hasLabel(defect, ORDER_DEFECT.damaged, ORDER_DEFECT.incorrectQuantity) && !input.additionalInfo) {
      throw new HttpError(400, 'Additional info is mandatory: describe the problem and how many products are affected');
    }
    if (await prisma.orderReport.findUnique({ where: reportKey(input.orderPartId, input.orderDefectId) })) {
      throw new HttpError(409, `This order part has already been reported as "${defect.label}"`);
    }

    const issueReported = await orderStatusService.getByLabel(ORDER_STATUS.issueReported);
    // One transaction: if the report can't be saved, the order status stays as it was (E3)
    const [report] = await prisma.$transaction([
      prisma.orderReport.create({ data: input, include: reportDetails }),
      prisma.order.update({ where: { id: order.id }, data: { statusId: issueReported.id } }),
    ]);

    // A second report on an order that already has an issue doesn't change its status, so there's nothing to send
    if (order.statusId !== issueReported.id) {
      await orderTrackingService.reportStatusChange(order.id, order.status.label, issueReported);
    }

    const result = withPriority(report);
    if (result.priority) {
      await notificationService.sendPriorityReport(result.orderPart.order, part.sku, defect.label, input.additionalInfo);
    }
    return result;
  }

  async update(orderPartId: number, orderDefectId: number, input: UpdateOrderReportInput) {
    await this.getByKey(orderPartId, orderDefectId);
    const report = await prisma.orderReport.update({
      where: reportKey(orderPartId, orderDefectId),
      data: input,
      include: reportDetails,
    });
    return withPriority(report);
  }
}

export const orderReportService = new OrderReportService();

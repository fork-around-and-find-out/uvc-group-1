import { prisma } from '../lib/prisma.js';
import { addDays, formatDay } from '../lib/dates.js';
import { CONTACT_ACTION, PICKING_STATUS } from './TaskService.js';
import type { Order, Prisma } from '../generated/prisma/client.js';
import type { PaginationQuery } from '../validation/schemas.js';

interface NewDelay {
  // The organization that reported it, as named in the seed
  author: string;
  days: number;
  // Why, e.g. 'stuck in customs'; null when the service didn't say
  reason: string | null;
}

// What kind of delay it is, from the organization that reported it
const DELAY_TYPES: Record<string, string> = {
  DHL: 'Shipping delay',
  PRINTZ: 'Production delay',
  'Hong Kong': 'Supplier delay',
  Warehouse: 'Warehouse delay',
  Webshop: 'Webshop delay',
};

const totalDays = (reports: { delayDays: number }[]) => reports.reduce((sum, { delayDays }) => sum + delayDays, 0);

// Every delay of an order is saved here, whoever reports it. A delay moves the order's expected delivery and gives
// staff a task to contact the customer. Resolving the task leaves the delay, so the webshop can keep explaining the date.
export class DelayService {
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.delay.findMany({ orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  // A service reported a delay on the order itself
  async add(orderId: number, delay: NewDelay) {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
      await this.save(tx, order, delay);
    });
  }

  // Hong Kong or DHL reported a delay on a purchase order: the order that waits for its stock is later too.
  // The delay is already saved on the purchase order when this is called.
  async addFromPurchaseOrder(purchaseOrder: { id: number; orderId: number | null }, delay: Omit<NewDelay, 'days'>) {
    const { id: purchaseOrderId, orderId } = purchaseOrder;
    // It only refills the stock, so no customer waits for it
    if (orderId === null) return;

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { delays: true, statusChanges: { where: { newStatus: PICKING_STATUS } } },
      });
      // The Control Tower doesn't have the order, or the order got its stock already and doesn't wait anymore
      if (!order || order.statusChanges.length > 0) return;

      // An order can wait for several purchase orders. It leaves when the slowest one is in, so only the days that
      // make the longest delay longer are added
      const purchaseOrders = await tx.purchaseOrder.findMany({
        where: { orderId },
        include: { statusChanges: true, exceptions: true },
      });
      const longest = Math.max(...purchaseOrders.map((po) => totalDays([...po.statusChanges, ...po.exceptions])));
      const alreadyAdded = order.delays
        .filter((earlier) => earlier.purchaseOrderId !== null)
        .reduce((sum, { days }) => sum + days, 0);
      const days = longest - alreadyAdded;
      if (days > 0) await this.save(tx, order, { ...delay, days }, purchaseOrderId);
    });
  }

  // New expected delivery = previous expected delivery + the delay (FR55), and one task per delay (FR4)
  private async save(tx: Prisma.TransactionClient, order: Order, { author, days, reason }: NewDelay, purchaseOrderId?: number) {
    const estimatedDeliveryTime = addDays(order.estimatedDeliveryTime, days);
    await tx.order.update({ where: { id: order.id }, data: { estimatedDeliveryTime } });
    await tx.delay.create({ data: { orderId: order.id, purchaseOrderId, author, days, reason } });

    // e.g. "Shipping delay at DHL on order #2 (PO-7, stuck in customs): 1 day later, now expected on 21 December 2026"
    const type = DELAY_TYPES[author] ?? 'Delay';
    // "Warehouse delay", not "Warehouse delay at Warehouse"
    const at = type.startsWith(author) ? '' : ` at ${author}`;
    const details = [purchaseOrderId === undefined ? null : `PO-${purchaseOrderId}`, reason].filter((detail) => detail !== null);
    const why = details.length === 0 ? '' : ` (${details.join(', ')})`;
    await tx.task.create({
      data: {
        orderId: order.id,
        description: `${type}${at} on order #${order.id}${why}: ${days} ${days === 1 ? 'day' : 'days'} later, now expected on ${formatDay(estimatedDeliveryTime)}`,
        action: CONTACT_ACTION,
      },
    });
  }
}

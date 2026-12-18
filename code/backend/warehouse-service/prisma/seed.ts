import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting Warehouse service database seed...');

  // The warehouse chain, in order: Received, Picking, Packed, and Ready for pickup
  // when it reaches Ready for pickup the order is passed on to DHL
  const statuses = [
    { id: 1, label: 'Received', description: 'Order received', delay: 0 },
    { id: 4, label: 'Picking', description: 'Order is being picked', delay: 0 },
    { id: 5, label: 'Packed', description: 'Order has been packed', delay: 0 },
    { id: 6, label: 'Ready for pickup', description: 'Order is now waiting for DHL pickup', delay: 0 },
    { id: 7, label: 'Delayed', description: 'Order is delayed in the warehouse', delay: 2 }
  ];
  for (const status of statuses) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  // Orders from before a restart go, with their parts: the webshop and the Control Tower start again without them,
  // and one that still waits for stock would take the stock of a new order
  await prisma.order.deleteMany();
  // Processing (2) and Shipped (3) are not part of the chain anymore
  await prisma.orderStatus.deleteMany({ where: { id: { in: [2, 3] } } });

  // Every order of the webshop seed (an order has the same GFU id in every service), each with its order part, at the
  // same stage as in the other services' seeds (the Control Tower's has every status change):
  // - Order 1 is ready for pickup: DHL is booked to take it to PRINTZ. It is a business order in the webshop, so it
  //   would take arriving stock before B2C orders (US-014).
  // - Order 2 left the warehouse long ago: DHL is bringing it from PRINTZ to the customer.
  // - Order 3 waits for its 5 white cushions: there were none left, so they are ordered from Hong Kong (purchase
  //   order 100005 in the Control Tower). Once cushions are received, it takes them and starts at Picking.
  // - Orders 4-113 are the webshop's delivered history orders, made with the same formula (keep it the same there).
  const RECEIVED = 1;
  const READY_FOR_PICKUP = 6;
  const HISTORY_SKUS = ['02-L-W-01', '03-M-B-01', '01-S-P-01', '02-L-W-01', '03-M-B-01', '02-L-W-01'];
  const historyOrders = Array.from({ length: 110 }, (_, i) => ({
    id: 4 + i,
    // Only customer 1 of the webshop is a business
    customerType: i % 5 === 0 ? 'B2B' : 'B2C',
    statusId: READY_FOR_PICKUP,
    parts: [{ id: 4 + i, sku: HISTORY_SKUS[i % HISTORY_SKUS.length], quantity: 1 + ((i * 7) % 5) }],
  }));
  const orders = [
    { id: 1, customerType: 'B2B', statusId: READY_FOR_PICKUP, parts: [{ id: 1, sku: '02-L-W-00', quantity: 20000 }] },
    { id: 2, customerType: 'B2C', statusId: READY_FOR_PICKUP, parts: [{ id: 2, sku: '03-M-B-00', quantity: 1 }] },
    { id: 3, customerType: 'B2C', statusId: RECEIVED, parts: [{ id: 3, sku: '06-M-W-00', quantity: 5, inStock: false }] },
    ...historyOrders,
  ];
  for (const { parts, ...order } of orders) {
    await prisma.order.create({ data: { ...order, parts: { create: parts } } });
  }

  // Every product the webshop sells. Four are below their reorder threshold: two are low on stock, two are out of stock.
  // The Control Tower and Hong Kong seeds have a purchase order on its way for each of the four, up to the threshold
  // (for the white cushions, next to the one order 3 waits for).
  // The ceramic mugs (02) are fragile; the teddy bears, shirts and cushions are not.
  const stockItems = [
    { sku: '01-S-P-00', quantity: 25000, threshold: 10000 },
    { sku: '01-S-P-01', quantity: 86, threshold: 8359 }, // low on stock
    { sku: '02-L-B-00', quantity: 241, threshold: 159, fragile: true },
    { sku: '02-L-W-00', quantity: 40000, threshold: 10000, fragile: true },
    { sku: '02-L-W-01', quantity: 0, threshold: 8216, fragile: true }, // out of stock
    { sku: '03-L-W-00', quantity: 5393, threshold: 2618 },
    { sku: '03-M-B-00', quantity: 50000, threshold: 10000 },
    { sku: '03-M-B-01', quantity: 62, threshold: 3340 }, // low on stock
    { sku: '03-M-P-00', quantity: 436, threshold: 157 },
    { sku: '03-M-W-00', quantity: 134, threshold: 109 },
    { sku: '06-M-B-00', quantity: 376, threshold: 186 },
    { sku: '06-M-W-00', quantity: 0, threshold: 7140 }, // out of stock
  ];
  for (const item of stockItems) {
    await prisma.stock.upsert({
      where: { sku: item.sku },
      update: { quantity: item.quantity, threshold: item.threshold, fragile: item.fragile ?? false },
      create: item,
    });
  }

  console.log('Warehouse service database seeded successfully.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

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

  // Processing (2) and Shipped (3) are not part of the chain anymore; their orders go back to Received
  await prisma.order.updateMany({ where: { statusId: { in: [2, 3] } }, data: { statusId: 1 } });
  await prisma.orderStatus.deleteMany({ where: { id: { in: [2, 3] } } });

  // The earlier sample orders 100001-100003 had made-up SKUs that no product has; remove them from databases seeded before
  await prisma.order.deleteMany({ where: { id: { in: [100001, 100002, 100003] } } });

  // The webshop's three seeded orders (an order has the same GFU id in every service), each with its order part
  const orders = [
    { id: 1, statusId: 6, parts: [{ id: 1, sku: '02-L-W-00', quantity: 20000 }] },
    { id: 2, statusId: 5, parts: [{ id: 2, sku: '03-M-B-00', quantity: 1 }] },
    { id: 3, statusId: 4, parts: [{ id: 3, sku: '01-S-P-00', quantity: 5 }] },
  ];
  for (const { parts, ...order } of orders) {
    await prisma.order.upsert({
      where: { id: order.id },
      update: { statusId: order.statusId },
      create: order,
    });
    for (const part of parts) {
      await prisma.orderPart.upsert({
        where: { id: part.id },
        update: { orderId: order.id, sku: part.sku, quantity: part.quantity },
        create: { ...part, orderId: order.id },
      });
    }
  }

  // Every product the webshop sells. Four are below their reorder threshold: two are low on stock, two are out of stock.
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

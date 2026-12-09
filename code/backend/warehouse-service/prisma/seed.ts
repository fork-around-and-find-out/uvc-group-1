import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting Warehouse service database seed...');

  const statuses = [
    { id: 1, label: 'Received', description: 'Order received', delay: 0 },
    { id: 2, label: 'Processing', description: 'Order is being processed', delay: 0 },
    { id: 3, label: 'Shipped', description: 'Order has been shipped', delay: 0 },
    { id: 4, label: 'Picking', description: 'Order is being picked', delay: 0 },
    { id: 5, label: 'Packed', description: 'Order has been packed', delay: 0 },
    { id: 6, label: 'Ready for pickup', description: 'Order is now waiting for DHL pickup', delay: 0 },
  ];
  for (const status of statuses) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  const orders = [
    { id: 100001, sku: 'WH-ITEM-001', quantity: 5, statusId: 1 },
    { id: 100002, sku: 'WH-ITEM-002', quantity: 3, statusId: 2 },
    { id: 100003, sku: 'WH-ITEM-001', quantity: 8, statusId: 3 },
  ];
  for (const order of orders) {
    await prisma.order.upsert({
      where: { id: order.id },
      update: { sku: order.sku, quantity: order.quantity, statusId: order.statusId },
      create: order,
    });
  }

  // Every product the webshop sells. Four are below their reorder threshold: two are low on stock, two are out of stock.
  const stockItems = [
    { sku: '01-S-P-00', quantity: 25000, threshold: 10000 },
    { sku: '01-S-P-01', quantity: 86, threshold: 8359 }, // low on stock
    { sku: '02-L-B-00', quantity: 241, threshold: 159 },
    { sku: '02-L-W-00', quantity: 40000, threshold: 10000 },
    { sku: '02-L-W-01', quantity: 0, threshold: 8216 }, // out of stock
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
      update: { quantity: item.quantity, threshold: item.threshold },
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

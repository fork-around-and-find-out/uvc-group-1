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
    { id: 100001, statusId: 1, gfuOrderId: 100001 },
    { id: 100002, statusId: 2, gfuOrderId: 100002 },
    { id: 100003, statusId: 3, gfuOrderId: 100003 }
  ];
  for (const order of orders) {
    await prisma.order.upsert({
      where: { id: order.id },
      update: { statusId: order.statusId, gfuOrderId: order.gfuOrderId },
      create: order
    });
  }

  const stockItems = [
    { sku: 'WH-ITEM-001', quantity: 25, threshold: 10 },
    { sku: 'WH-ITEM-002', quantity: 12, threshold: null },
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

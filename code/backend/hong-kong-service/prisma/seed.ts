import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting Hong Kong service database seed...');

  const statuses = [
    { id: 1, label: 'Received', description: 'Order received', delay: 0 },
    { id: 2, label: 'Processing', description: 'Order is being processed', delay: 1 },
    { id: 3, label: 'Shipped', description: 'Order has been shipped', delay: 2 },
  ];
  for (const status of statuses) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  const orders = [
    { gfuOrderId: 100001, statusId: 1 },
    { gfuOrderId: 100002, statusId: 2 },
    { gfuOrderId: 100003, statusId: 3 },
  ];
  for (const order of orders) {
    await prisma.order.upsert({
      where: { gfuOrderId: order.gfuOrderId },
      update: { statusId: order.statusId },
      create: order,
    });
  }

  const stockItems = [
    { sku: 'HK-ITEM-001', quantity: 25 },
    { sku: 'HK-ITEM-002', quantity: 12 },
  ];
  for (const item of stockItems) {
    await prisma.stock.upsert({
      where: { sku: item.sku },
      update: { quantity: item.quantity },
      create: item,
    });
  }

  console.log('Hong Kong service database seeded successfully.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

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
  ];
  for (const status of statuses) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  const orders = [
    { id: 100001, statusId: 1 },
    { id: 100002, statusId: 2 },
    { id: 100003, statusId: 3 },
  ];
  for (const order of orders) {
    await prisma.order.upsert({
      where: { id: order.id },
      update: { statusId: order.statusId },
      create: order,
    });
  }

  const stockItems = [
    { sku: '01-S-P-00', quantity: 25000, threshold: 10000 },
    { sku: '02-L-W-00', quantity: 40000, threshold: 10000 },
    { sku: '03-M-B-00', quantity: 50000, threshold: 10000 }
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

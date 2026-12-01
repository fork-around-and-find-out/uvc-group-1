import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting Hong Kong service database seed...');

  const english = await prisma.language.upsert({
    where: { label: 'English' },
    update: {},
    create: { label: 'English' },
  });
  const dutch = await prisma.language.upsert({
    where: { label: 'Dutch' },
    update: {},
    create: { label: 'Dutch' },
  });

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

  const metadata = [
    {
      messageId: '00000000-0000-4000-8000-000000000001',
      originalRequestUri: '/orders',
      apiVersionNo: 1,
      limit: 50,
      offset: 0,
      languageId: english.id,
    },
    {
      messageId: '00000000-0000-4000-8000-000000000002',
      originalRequestUri: '/stock',
      apiVersionNo: 1,
      limit: 50,
      offset: 0,
      languageId: dutch.id,
    },
  ];
  for (const meta of metadata) {
    await prisma.meta.upsert({
      where: { messageId: meta.messageId },
      update: meta,
      create: meta,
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

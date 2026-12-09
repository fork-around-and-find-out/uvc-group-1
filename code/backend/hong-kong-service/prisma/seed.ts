import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Midnight UTC of the day `days` from today, the way expected arrival dates are stored
function daysFromNow(days: number) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

async function main() {
  console.log('Starting Hong Kong service database seed...');

  // The purchase order statuses from FR14. Upserted from the last id to the first: older databases
  // had 'Shipped' as id 3, so id 3 has to be renamed before id 2 can take that label
  const statuses = [
    { id: 1, label: 'Ordered', description: 'Purchase order sent to Hong Kong Novelty Goods', delay: 0, received: false },
    { id: 2, label: 'Shipped', description: 'Shipped from Hong Kong', delay: 0, received: false },
    { id: 3, label: 'In customs (Hong Kong)', description: 'Waiting for customs clearance in Hong Kong', delay: 0, received: false },
    { id: 4, label: 'In customs (Netherlands)', description: 'Waiting for customs clearance in the Netherlands', delay: 0, received: false },
    { id: 5, label: 'Received at warehouse', description: 'Received at the warehouse in Middelburg', delay: 0, received: true },
  ];
  for (const status of [...statuses].reverse()) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  // Expected arrival dates relative to today, so there is always one late order to show:
  // 100002 is late (date passed, not received), 100003 is not (date passed, but received)
  const purchaseOrder = (gfuOrderId: number, sku: string, quantity: number, statusId: number, daysFromToday: number) => ({
    gfuOrderId,
    sku,
    quantity,
    statusId,
    expectedArrival: daysFromNow(daysFromToday),
  });
  const orders = [
    purchaseOrder(100001, 'HK-ITEM-001', 200, 2, 5),
    purchaseOrder(100002, 'HK-ITEM-002', 150, 1, -3),
    purchaseOrder(100003, 'HK-ITEM-001', 100, 5, -6),
    purchaseOrder(100004, 'HK-ITEM-002', 240, 4, 1),
  ];
  for (const order of orders) {
    await prisma.order.upsert({
      where: { gfuOrderId: order.gfuOrderId },
      update: order,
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

import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting database seed...');

  // Orders reference statuses, so they are removed first
  await prisma.printzOrder.deleteMany();
  await prisma.printzStatus.deleteMany();

  // Fixed ids so the orders below (and other services) can rely on them
  await prisma.printzStatus.createMany({
    data: [
      { id: 1, label: 'Received', description: 'The print order has been received', delay: 0 },
      { id: 2, label: 'Printing', description: 'The order is being printed', delay: 0 },
      { id: 3, label: 'Quality check', description: 'The print is being checked for defects', delay: 0 },
      { id: 4, label: 'Delayed', description: 'The order is delayed', delay: 2 },
      { id: 5, label: 'Ready for pickup', description: 'The print is ready to be picked up', delay: 0 },
      { id: 6, label: 'Picked up', description: 'The print has been picked up', delay: 0 },
    ],
  });

  // One production order per product of a customer order. GFU orders 1-3 and their SKUs match the webshop seed,
  // so each production order links to a real customer order and product (US-012)
  await prisma.printzOrder.createMany({
    data: [
      { gfuOrderId: 1, sku: '02-L-W-00', statusId: 1 },
      { gfuOrderId: 2, sku: '03-M-B-00', statusId: 2 },
      { gfuOrderId: 3, sku: '01-S-P-00', statusId: 3 },
      { gfuOrderId: 4, sku: '06-M-W-00', statusId: 4 },
      { gfuOrderId: 5, sku: '02-L-B-00', statusId: 5 },
      { gfuOrderId: 6, sku: '03-M-W-00', statusId: 6 },
    ],
  });

  console.log('Database seeded successfully.');
  console.log('Created 6 statuses and 6 orders.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

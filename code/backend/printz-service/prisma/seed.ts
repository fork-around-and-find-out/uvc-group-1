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

  // Fixed ids, because the DHL seed links its blank-item shipments to production orders 1-4
  await prisma.printzOrder.createMany({
    data: [
      { id: 1, gfuOrderId: 1, statusId: 1 },
      { id: 2, gfuOrderId: 2, statusId: 2 },
      { id: 3, gfuOrderId: 3, statusId: 3 },
      { id: 4, gfuOrderId: 4, statusId: 4 },
      { id: 5, gfuOrderId: 5, statusId: 5 },
      { id: 6, gfuOrderId: 6, statusId: 6 },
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

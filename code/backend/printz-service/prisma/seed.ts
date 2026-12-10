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

  // The same orders as the Control Tower seed (and the webshop's, with their products). Orders that
  // haven't reached PRINTZ yet start at 'Delayed', so DHL delivering them visibly moves them to 'Received'.
  await prisma.printzOrder.createMany({
    data: [
      // Control Tower: PICKING at the warehouse; DHL still has to bring it to PRINTZ
      { gfuOrderId: 1, sku: '02-L-W-00', statusId: 4 },
      // Control Tower: IN_TRANSIT with DHL to the customer, so PRINTZ is done with it
      { gfuOrderId: 2, sku: '03-M-B-00', statusId: 6 },
      // Control Tower: IN_PRODUCTION in Hong Kong; it comes to PRINTZ after the warehouse
      { gfuOrderId: 3, sku: '01-S-P-00', statusId: 4 },
    ],
  });

  console.log('Database seeded successfully.');
  console.log('Created 6 statuses and 3 orders.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

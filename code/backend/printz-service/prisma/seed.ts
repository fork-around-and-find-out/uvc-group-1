import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting database seed...');

  // Children before parents: status changes reference orders, orders reference statuses
  await prisma.printzStatusChange.deleteMany();
  await prisma.printzOrder.deleteMany();
  await prisma.printzStatus.deleteMany();

  // The only four production statuses (US-029), with fixed ids in the order an order goes through them.
  // 'Received' is the status the user story calls Pending: DHL sets a delivered order to it by this label.
  // 'Ready for Pickup' is the last one: PRINTZ then books DHL to bring the order to the customer.
  await prisma.printzStatus.createMany({
    data: [
      { id: 1, label: 'Received', description: 'The order is waiting to be produced', delay: 0 },
      { id: 2, label: 'In Production', description: 'The order is being printed', delay: 0 },
      { id: 3, label: 'Delayed', description: 'The order is delayed', delay: 2 },
      { id: 4, label: 'Ready for Pickup', description: 'The order is ready to be picked up by DHL', delay: 0 },
    ],
  });

  await prisma.printzOrder.createMany({
    data: [
      { gfuOrderId: 1, sku: '02-L-W-00', statusId: 1 },
      { gfuOrderId: 2, sku: '03-M-B-00', statusId: 2 },
      { gfuOrderId: 3, sku: '01-S-P-00', statusId: 3 },
      { gfuOrderId: 4, sku: '06-M-W-00', statusId: 4 },
      { gfuOrderId: 5, sku: '02-L-B-00', statusId: 1 },
      { gfuOrderId: 6, sku: '03-M-W-00', statusId: 2 },
    ],
  });

  console.log('Database seeded successfully.');
  console.log('Created 4 statuses and 6 orders.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

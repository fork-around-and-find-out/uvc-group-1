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

  // The same orders as the Control Tower seed (and the webshop's, with their products). Orders that
  // haven't reached PRINTZ yet start at 'Delayed', so DHL delivering them visibly moves them to 'Received'.
  await prisma.printzOrder.createMany({
    data: [
      // Control Tower: PICKING at the warehouse; DHL still has to bring it to PRINTZ (Delayed).
      // A business order in the webshop, so it is produced before B2C orders (US-014)
      { gfuOrderId: 1, sku: '02-L-W-00', customerType: 'B2B', statusId: 3 },
      // Control Tower: IN_TRANSIT with DHL to the customer, so PRINTZ is done with it (Ready for Pickup)
      { gfuOrderId: 2, sku: '03-M-B-00', customerType: 'B2C', statusId: 4 },
      // Control Tower: IN_PRODUCTION in Hong Kong; it comes to PRINTZ after the warehouse (Delayed)
      { gfuOrderId: 3, sku: '01-S-P-00', customerType: 'B2C', statusId: 3 },
    ],
  });

  console.log('Database seeded successfully.');
  console.log('Created 4 statuses and 3 orders.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

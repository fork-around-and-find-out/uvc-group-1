import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

const RECEIVED = 1;
const READY_FOR_PICKUP = 4;

// The status changes of an order PRINTZ has finished, with the hours after the webshop handed it to the warehouse, as
// in the Control Tower seed: DHL delivers it after 30 hours and sets it to Received, then PRINTZ prints it
const FINISHED = [
  { lastStatus: 'Received', newStatus: 'Received', hours: 30 },
  { lastStatus: 'Received', newStatus: 'In Production', hours: 36 },
  { lastStatus: 'In Production', newStatus: 'Ready for Pickup', hours: 44 },
];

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
      { id: RECEIVED, label: 'Received', description: 'The order is waiting to be produced', delay: 0 },
      { id: 2, label: 'In Production', description: 'The order is being printed', delay: 0 },
      { id: 3, label: 'Delayed', description: 'The order is delayed', delay: 2 },
      { id: READY_FOR_PICKUP, label: 'Ready for Pickup', description: 'The order is ready to be picked up by DHL', delay: 0 },
    ],
  });

  // Every order of the webshop seed: the webshop creates its production order when it hands the order to the
  // warehouse, with the first personalised product (or the first product), the customer type and the order date. At
  // the same stage as in the Control Tower seed:
  // - Orders 1 and 3 haven't reached PRINTZ yet, so they are at the first status without any change, like every new
  //   order: when DHL delivers them, it sets them to Received, which PRINTZ then reports to the Control Tower.
  //   Order 1 is a business order in the webshop, so it is produced before B2C orders (US-014).
  // - Order 2 (handed over 70 hours ago) is printed, and DHL is bringing it to the customer.
  // - Orders 4-113 are the webshop's delivered history orders, made with the same formula (keep it the same there).
  //   DHL passed on the fragile tag of their mugs.
  // handedOverAt: when the webshop handed a finished order to the warehouse, which its status changes count from
  const HISTORY_SKUS = ['02-L-W-01', '03-M-B-01', '01-S-P-01', '02-L-W-01', '03-M-B-01', '02-L-W-01'];
  const orders = [
    { gfuOrderId: 1, sku: '02-L-W-00', customerType: 'B2B', orderedAt: hoursFromNow(-30), statusId: RECEIVED, handedOverAt: null },
    { gfuOrderId: 2, sku: '03-M-B-00', customerType: 'B2C', orderedAt: hoursFromNow(-70), statusId: READY_FOR_PICKUP, handedOverAt: hoursFromNow(-70) },
    { gfuOrderId: 3, sku: '06-M-W-00', customerType: 'B2C', orderedAt: hoursFromNow(-26), statusId: RECEIVED, handedOverAt: null },
    ...Array.from({ length: 110 }, (_, i) => {
      const orderedAt = new Date(Date.now() - (i * 3 + 4) * DAY_MS);
      const sku = HISTORY_SKUS[i % HISTORY_SKUS.length];
      return {
        gfuOrderId: 4 + i,
        sku,
        fragile: sku.startsWith('02-'),
        // Only customer 1 of the webshop is a business
        customerType: i % 5 === 0 ? 'B2B' : 'B2C',
        orderedAt,
        statusId: READY_FOR_PICKUP,
        // Paid by card, so handed over when it was ordered
        handedOverAt: orderedAt,
      };
    }),
  ];

  for (const { handedOverAt, ...order } of orders) {
    await prisma.printzOrder.create({
      data: {
        ...order,
        statusChanges: handedOverAt === null ? undefined : {
          create: FINISHED.map(({ hours, ...change }) => ({
            ...change,
            changedAt: new Date(handedOverAt.getTime() + hours * HOUR_MS),
          })),
        },
      },
    });
  }

  console.log('Database seeded successfully.');
  console.log(`Created 4 statuses and ${orders.length} orders.`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

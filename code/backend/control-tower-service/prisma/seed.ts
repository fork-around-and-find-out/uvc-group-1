import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Helper: a date N hours from now
const hoursFromNow = (h: number) => new Date(Date.now() + h * HOUR_MS);

// Helper: a date in CET, e.g. "2026-12-10T13:20:00+01:00" (the Docker image has no src/lib, so it is here too)
const inCet = (date: Date) =>
  date.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' }).replace(' ', 'T').replace(' GMT', '');

// The status changes the services send for an order on its way through the whole flow, in this order, with the hours
// after the webshop handed it to the warehouse ('processed'). The other services' seeds count with the same hours.
const FLOW = [
  { author: 'Warehouse', lastStatus: 'processed', newStatus: 'Received', hours: 0 },
  { author: 'Warehouse', lastStatus: 'Received', newStatus: 'Picking', hours: 2 },
  { author: 'Warehouse', lastStatus: 'Picking', newStatus: 'Packed', hours: 3 },
  // Ready for pickup books DHL to take it to PRINTZ; DHL collects it 2 hours later and needs a day
  { author: 'Warehouse', lastStatus: 'Packed', newStatus: 'Ready for pickup', hours: 4 },
  { author: 'DHL', lastStatus: 'NONE', newStatus: 'picked up', hours: 4 },
  { author: 'DHL', lastStatus: 'picked up', newStatus: 'in transit', hours: 6 },
  { author: 'DHL', lastStatus: 'in transit', newStatus: 'delivered', hours: 30 },
  // DHL hands it over by setting it to Received at PRINTZ
  { author: 'PRINTZ', lastStatus: 'Received', newStatus: 'Received', hours: 30 },
  { author: 'PRINTZ', lastStatus: 'Received', newStatus: 'In Production', hours: 36 },
  // Ready for Pickup books DHL to bring it to the customer, which takes 2 days
  { author: 'PRINTZ', lastStatus: 'In Production', newStatus: 'Ready for Pickup', hours: 44 },
  { author: 'DHL', lastStatus: 'NONE', newStatus: 'picked up', hours: 44 },
  { author: 'DHL', lastStatus: 'picked up', newStatus: 'in transit', hours: 46 },
  { author: 'DHL', lastStatus: 'in transit', newStatus: 'delivered', hours: 94 },
] as const;
// When nothing is delayed, the customer has the order this many hours after the hand-over
const DELIVERED_AFTER_HOURS = FLOW[FLOW.length - 1].hours;

// What the webshop seed's history orders (4-113) have: the same formula. They are delivered, so they went through every step.
const HISTORY_ORDERS = 110;
const historyOrders = Array.from({ length: HISTORY_ORDERS }, (_, i) => ({
  id: 4 + i,
  customer: 1 + (i % 5),
  placedAt: new Date(Date.now() - (i * 3 + 4) * DAY_MS),
}));

async function main() {
  console.log('Starting database seed...');

  // Clear tables (children before parents to respect foreign keys)
  await prisma.statusChange.deleteMany();
  await prisma.task.deleteMany();
  await prisma.delay.deleteMany();
  await prisma.order.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.controlTowerStaff.deleteMany();
  await prisma.purchaseOrderStatusChange.deleteMany();
  await prisma.purchaseOrderException.deleteMany();
  await prisma.purchaseOrder.deleteMany();

  // --- Control tower staff ---
  // NOTE: plain-text passwords are for dummy data only; hash them in real use.
  await prisma.controlTowerStaff.createMany({
    data: [
      { username: 'admin', password: 'admin123', role: 'admin' },
      { username: 'jdoe', password: 'password123', role: 'operator' },
      { username: 'msmith', password: 'password123', role: 'operator' },
      { username: 'viewer', password: 'viewer123', role: 'viewer' },
    ],
  });

  // --- Organizations ---
  // The services report their status changes under these names, spelled exactly the same
  const orgNames = ['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ'];
  const orgId = new Map<string, number>();
  for (const name of orgNames) {
    orgId.set(name, (await prisma.organization.create({ data: { name } })).id);
  }

  // --- Orders ---
  // Every order of the webshop seed, with the same id, customer and expected delivery: the Control Tower gets the
  // customer details and the products from the webshop. Each one has the status changes the services would have sent
  // it so far, at the same stage as in their seeds; its status and owner are those of its last status change.
  // - Order 1 (bank transfer): the staff saw the payment 8 hours ago, the warehouse packed it and DHL is booked to
  //   take it to PRINTZ.
  // - Order 2 (card, 70 hours ago): PRINTZ printed it and DHL left with it to the customer a day ago.
  // - Order 3 (Wero, 26 hours ago): the warehouse had no white cushions left, so it waits for purchase order
  //   100005 from Hong Kong (15 days) and has a task for it.
  // - Orders 4-113: delivered.
  const orderSeeds = [
    { id: 1, customer: 1, placedAt: hoursFromNow(-30), processedAt: hoursFromNow(-8), steps: 5 },
    { id: 2, customer: 3, placedAt: hoursFromNow(-70), processedAt: hoursFromNow(-70), steps: 12 },
    {
      id: 3,
      customer: 4,
      placedAt: hoursFromNow(-26),
      processedAt: hoursFromNow(-26),
      steps: 1,
      estimatedDeliveryTime: hoursFromNow(-26 + 15 * 24 + DELIVERED_AFTER_HOURS),
    },
    ...historyOrders.map(({ id, customer, placedAt }) => ({ id, customer, placedAt, processedAt: placedAt, steps: FLOW.length })),
  ];

  const statusChanges: { orderId: number; author: number; lastStatus: string; newStatus: string; changedAt: Date }[] = [];
  for (const { id, customer, placedAt, processedAt, steps, ...order } of orderSeeds) {
    const at = (hours: number) => new Date(processedAt.getTime() + hours * HOUR_MS);
    const changes = [
      // The webshop creates the order at the Control Tower as CREATED, then reports its own statuses
      { author: 'Webshop', lastStatus: 'CREATED', newStatus: 'placed', changedAt: placedAt },
      { author: 'Webshop', lastStatus: 'placed', newStatus: 'processed', changedAt: processedAt },
      ...FLOW.slice(0, steps).map(({ hours, ...change }) => ({ ...change, changedAt: at(hours) })),
    ];
    const last = changes[changes.length - 1];
    await prisma.order.create({
      data: {
        id,
        customer,
        currentOwner: orgId.get(last.author)!,
        status: last.newStatus,
        estimatedDeliveryTime: order.estimatedDeliveryTime ?? at(DELIVERED_AFTER_HOURS),
      },
    });
    statusChanges.push(...changes.map(({ author, ...change }) => ({ ...change, orderId: id, author: orgId.get(author)! })));
  }

  // --- Status changes ---
  // In the order they happened, as the services sent them
  statusChanges.sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());
  await prisma.statusChange.createMany({ data: statusChanges });

  // --- Purchase orders to Hong Kong ---
  // The Hong Kong seed has the same ones; DHL's seed has the shipment of 100003, and the warehouse's has the stock.
  // - 100001-100004 refill products the warehouse has below their re-order threshold, up to the threshold.
  // - 100005 has the 5 white cushions order 3 waits for. 100002 already refills them up to the threshold, so the
  //   warehouse didn't need another one.
  // Hong Kong expects each one 15 days after it was requested (14 days of shipping + 1 day turnaround).
  const purchaseOrders = [
    { id: 100001, sku: '02-L-W-01', quantity: 8216, requestedDate: hoursFromNow(-20), statuses: ['Confirmed'] },
    { id: 100002, sku: '06-M-W-00', quantity: 7140, requestedDate: hoursFromNow(-40), statuses: ['Confirmed', 'Preparing'] },
    {
      id: 100003,
      sku: '03-M-B-01',
      quantity: 3278,
      requestedDate: hoursFromNow(-50),
      statuses: ['Confirmed', 'Preparing', 'Ready for pickup', 'Picked up'],
    },
    { id: 100004, sku: '01-S-P-01', quantity: 8273, requestedDate: hoursFromNow(-12), statuses: ['Confirmed'] },
    { id: 100005, sku: '06-M-W-00', quantity: 5, orderId: 3, requestedDate: hoursFromNow(-26), statuses: ['Confirmed'] },
  ];
  for (const { statuses, ...purchaseOrder } of purchaseOrders) {
    const expectedArrival = new Date(purchaseOrder.requestedDate.getTime() + 15 * DAY_MS);
    await prisma.purchaseOrder.create({
      data: {
        ...purchaseOrder,
        sent: true,
        status: statuses[statuses.length - 1],
        expectedArrival: inCet(expectedArrival),
        // Hong Kong reports a status every few hours; DHL reports 'Picked up' once it has booked the shipment
        statusChanges: {
          create: statuses.map((status, index) => ({
            status,
            changedAt: inCet(new Date(purchaseOrder.requestedDate.getTime() + index * 8 * HOUR_MS)),
            author: status === 'Picked up' ? 'DHL' : 'Hong Kong',
          })),
        },
      },
    });
  }

  // --- Tasks ---
  // The warehouse ordered the cushions for order 3 through the Control Tower, which gave its staff this task (US-026).
  // It goes once the order has its stock and the warehouse starts picking it.
  await prisma.task.create({
    data: {
      orderId: 3,
      description: 'Not enough stock: 5 × 06-M-W-00 short. PO-100005 (5 pieces) is ordered from Hong Kong',
      action: 'RESTOCK',
    },
  });

  const counts = {
    staff: await prisma.controlTowerStaff.count(),
    organizations: await prisma.organization.count(),
    orders: await prisma.order.count(),
    tasks: await prisma.task.count(),
    statusChanges: await prisma.statusChange.count(),
    purchaseOrders: await prisma.purchaseOrder.count(),
  };

  console.log('Database seeded successfully.');
  console.table(counts);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

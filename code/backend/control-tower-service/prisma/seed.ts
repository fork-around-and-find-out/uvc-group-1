import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Helper: a date N hours from now
const hoursFromNow = (h: number) => new Date(Date.now() + h * 60 * 60 * 1000);

// Helper: a date in CET, e.g. "2026-12-10T13:20:00+01:00" (the Docker image has no src/lib, so it is here too)
const inCet = (date: Date) =>
  date.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' }).replace(' ', 'T').replace(' GMT', '');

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
  const orgNames = ['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ'];
  const orgs = [];
  for (const name of orgNames) {
    orgs.push(await prisma.organization.create({ data: { name } }));
  }
  const [hongKong, warehouse, webshop, dhl] = orgs;

  // --- Orders with nested tasks ---
  // An order has the same id as the order in the webshop-service, and its customer is a webshop customer id:
  // the Control Tower gets the customer details and the products from the webshop. These are the webshop's
  // three seeded orders.
  // The ids are fixed, so they stay the same every time the database is seeded again.
  const orderSeeds = [
    {
      id: 1,
      customer: 1,
      currentOwner: warehouse.id,
      status: 'PICKING',
      estimatedDeliveryTime: hoursFromNow(48),
      tasks: [
        { description: 'Pick items from aisle 4', action: 'PICK' },
        { description: 'Pack items into box', action: 'PACK' },
      ],
    },
    {
      id: 2,
      customer: 3,
      currentOwner: dhl.id,
      status: 'IN_TRANSIT',
      estimatedDeliveryTime: hoursFromNow(24),
      tasks: [
        { description: 'Transport to distribution center', action: 'TRANSPORT' },
        { description: 'Deliver to customer address', action: 'DELIVER' },
      ],
    },
    {
      id: 3,
      customer: 4,
      currentOwner: hongKong.id,
      status: 'IN_PRODUCTION',
      estimatedDeliveryTime: hoursFromNow(240),
      tasks: [
        { description: 'Produce items at Hong Kong facility', action: 'PRODUCE' },
        { description: 'Ship goods to warehouse', action: 'TRANSPORT' },
      ],
    },
  ];

  const orders = [];
  for (const { tasks, ...order } of orderSeeds) {
    orders.push(
      await prisma.order.create({
        data: { ...order, tasks: { create: tasks } },
      }),
    );
  }
  const [o1, o2, o3] = orders;

  // --- Status changes (history per order) ---
  await prisma.statusChange.createMany({
    data: [
      { orderId: o1.id, author: webshop.id, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: hoursFromNow(-30) },
      { orderId: o1.id, author: warehouse.id, lastStatus: 'CREATED', newStatus: 'PICKING', changedAt: hoursFromNow(-6) },

      { orderId: o2.id, author: webshop.id, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: hoursFromNow(-48) },
      { orderId: o2.id, author: warehouse.id, lastStatus: 'CREATED', newStatus: 'PICKING', changedAt: hoursFromNow(-36) },
      { orderId: o2.id, author: dhl.id, lastStatus: 'PICKING', newStatus: 'IN_TRANSIT', changedAt: hoursFromNow(-10) },

      { orderId: o3.id, author: webshop.id, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: hoursFromNow(-26) },
      { orderId: o3.id, author: hongKong.id, lastStatus: 'CREATED', newStatus: 'IN_PRODUCTION', changedAt: hoursFromNow(-2) },
    ],
  });

  // --- Purchase orders to Hong Kong ---
  // They refill the four products the warehouse seed has below their re-order threshold, so no order waits for them.
  // The Hong Kong seed has the same ones; DHL's seed has the shipment of 100003.
  const arrival = new Date();
  // 14 days of shipping + 1 day turnaround, as Hong Kong calculates it
  arrival.setUTCDate(arrival.getUTCDate() + 15);
  const purchaseOrders = [
    { id: 100001, sku: '02-L-W-01', quantity: 8216, status: 'Confirmed', author: 'Hong Kong' },
    { id: 100002, sku: '06-M-W-00', quantity: 7140, status: 'Preparing', author: 'Hong Kong' },
    { id: 100003, sku: '03-M-B-01', quantity: 3340, status: 'Pickup planned', author: 'DHL' },
    { id: 100004, sku: '01-S-P-01', quantity: 8273, status: 'Confirmed', author: 'Hong Kong' },
  ];
  for (const { author, ...purchaseOrder } of purchaseOrders) {
    await prisma.purchaseOrder.create({
      data: {
        ...purchaseOrder,
        sent: true,
        expectedArrival: inCet(arrival),
        statusChanges: { create: { status: purchaseOrder.status, changedAt: inCet(new Date()), author } },
      },
    });
  }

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
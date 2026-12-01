import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Helper: a date N hours from now
const hoursFromNow = (h: number) => new Date(Date.now() + h * 60 * 60 * 1000);

async function main() {
  console.log('Starting database seed...');

  // Clear tables (children before parents to respect foreign keys)
  await prisma.statusChange.deleteMany();
  await prisma.task.deleteMany();
  await prisma.order.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.controlTowerStaff.deleteMany();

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
  const [hongKong, warehouse, webshop, dhl, printz] = orgs;

  // --- Orders with nested tasks ---
  const orderSeeds = [
    {
      customer: 1001,
      currentOwner: warehouse.id,
      status: 'PICKING',
      estimatedDeliveryTime: hoursFromNow(48),
      tasks: [
        { description: 'Pick items from aisle 4', action: 'PICK' },
        { description: 'Pack items into box', action: 'PACK' },
      ],
    },
    {
      customer: 1002,
      currentOwner: dhl.id,
      status: 'IN_TRANSIT',
      estimatedDeliveryTime: hoursFromNow(24),
      tasks: [
        { description: 'Transport to distribution center', action: 'TRANSPORT' },
        { description: 'Deliver to customer address', action: 'DELIVER' },
      ],
    },
    {
      customer: 1003,
      currentOwner: hongKong.id,
      status: 'IN_PRODUCTION',
      estimatedDeliveryTime: hoursFromNow(240),
      tasks: [
        { description: 'Produce items at Hong Kong facility', action: 'PRODUCE' },
        { description: 'Ship goods to warehouse', action: 'TRANSPORT' },
      ],
    },
    {
      customer: 1001,
      currentOwner: dhl.id,
      status: 'DELIVERED',
      estimatedDeliveryTime: hoursFromNow(-12),
      tasks: [
        { description: 'Transport to customer', action: 'TRANSPORT' },
        { description: 'Collect delivery signature', action: 'CONFIRM' },
      ],
    },
    {
      customer: 1004,
      currentOwner: printz.id,
      status: 'PRINTING',
      estimatedDeliveryTime: hoursFromNow(96),
      tasks: [
        { description: 'Print custom design on items', action: 'PRINT' },
        { description: 'Send printed items to warehouse', action: 'TRANSPORT' },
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
  const [o1, o2, o3, o4, o5] = orders;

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

      { orderId: o4.id, author: webshop.id, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: hoursFromNow(-96) },
      { orderId: o4.id, author: warehouse.id, lastStatus: 'CREATED', newStatus: 'PICKING', changedAt: hoursFromNow(-72) },
      { orderId: o4.id, author: dhl.id, lastStatus: 'PICKING', newStatus: 'IN_TRANSIT', changedAt: hoursFromNow(-40) },
      { orderId: o4.id, author: dhl.id, lastStatus: 'IN_TRANSIT', newStatus: 'DELIVERED', changedAt: hoursFromNow(-14) },

      { orderId: o5.id, author: webshop.id, lastStatus: 'NONE', newStatus: 'CREATED', changedAt: hoursFromNow(-20) },
      { orderId: o5.id, author: printz.id, lastStatus: 'CREATED', newStatus: 'PRINTING', changedAt: hoursFromNow(-3) },
    ],
  });

  const counts = {
    staff: await prisma.controlTowerStaff.count(),
    organizations: await prisma.organization.count(),
    orders: await prisma.order.count(),
    tasks: await prisma.task.count(),
    statusChanges: await prisma.statusChange.count(),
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
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting database seed...');

  // The order in which each table is destroyed is important. Those tables earliest in the hierarchy are destroyed first.

  await prisma.orderReport.deleteMany();
  await prisma.orderDefect.deleteMany();
  await prisma.image.deleteMany();
  await prisma.orderPartText.deleteMany();
  await prisma.orderPart.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.orderStatus.deleteMany();

  // The order in which each table is created is important as well. Those tables deepest in the hierarchy are created first, or else the tables higher in the hierarchy don't have references to point to.
  // Thus, these tables are created in the exact opposite order in which they were destroyed prior.

  await prisma.orderStatus.createMany({
    data: [
      { id: 0, label: "delivered", description: "Order has been delivered succesfully" },
      { id: 1, label: "in transit", description: "Order has been shipped from warehouse and is in transit" },
      { id: 2, label: "processed", description: "Order has not yet been shipped. Warehouse is processing order for shipment" }
    ]
  });

  await prisma.customer.createMany({
    data: [
      { id: 0, username: 'Lukas', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentlukas@hz.nl', phone: '+310613371337', type: 'B2B' },
      { id: 1, username: 'Tyrone', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studenttyrone@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 2, username: 'Andrei', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentandrei@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 3, username: 'Darina', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentdarina@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 4, username: 'Ula', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentula@hz.nl', phone: '+310613371337', type: 'B2C' },
    ],
  });

  await prisma.order.createMany({
    data: [
      { id: 0, customerId: 0, paymentMethod: "bank-transfer", priceCents: 20000000, statusId: 0 },
      { id: 1, customerId: 2, paymentMethod: "credit-card", priceCents: 2000, statusId: 1 },
      { id: 2, customerId: 3, paymentMethod: "wero", priceCents: 5000, statusId: 2 }
    ]
  });

  await prisma.orderPart.createMany({
    data: [
      { id: 0, orderId: 0, sku: '02-L-W-00', quantity: 20000 },
      { id: 1, orderId: 1, sku: '03-M-B-00', quantity: 1 },
      { id: 2, orderId: 2, sku: '01-S-P-00', quantity: 5 }
    ]
  });

  await prisma.orderPartText.createMany({
    data: [
      { id: 0, orderPartId: 0, color: "white", size: "L", text: "Best Boss" },
      { id: 1, orderPartId: 1, color: "black", size: "M", text: "Give Me Chocolate" },
      { id: 2, orderPartId: 2, color: "pink", size: "S", text: "Best Friends Forever" }
    ]
  });

  await prisma.image.createMany({
    data: [
      { id: 0, orderPartId: 0, path: 'images/02lw00.jpg' },
      { id: 1, orderPartId: 1, path: 'images/03mb00.jpg' },
      { id: 2, orderPartId: 2, path: 'images/01sp00.jpg' }
    ]
  });

  await prisma.orderDefect.createMany({
    data: [
      { id: 0, label: "Damaged" },
      { id: 1, label: "Not Received" },
      { id: 2, label: "Incorrect Quantity" }
    ]
  });

  await prisma.orderReport.createMany({
    data: [
      { orderPartId: 0, orderDefectId: 0, additionalInfo: "20 out of 20000 coffee cups arrived completely shattered." }
    ]
  });

  console.log('Database seeded successfully.');
  console.log('Created 3 order statuses.');
  console.log('Created 5 customers.');
  console.log('Created 3 orders.');
  console.log('Created 3 order parts.')
  console.log('Created 3 order part texts.');
  console.log('Created 3 images.');
  console.log('Created 3 order defects.')
  console.log('Created 1 order report.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
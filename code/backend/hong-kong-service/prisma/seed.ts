import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting Hong Kong service database seed...');

  const statuses = [
    { id: 1, label: 'Confirmed', description: 'Hong Kong has confirmed the purchase order', delay: 0 },
    { id: 2, label: 'Preparing', description: 'The goods are being prepared', delay: 0 },
    { id: 3, label: 'Ready for pickup', description: 'The goods are ready for DHL to pick up', delay: 0 },
  ];
  for (const status of statuses) {
    await prisma.orderStatus.upsert({
      where: { id: status.id },
      update: status,
      create: status,
    });
  }

  // Stock must exist before orders, since orders reference a stock SKU.
  // The SKUs are the webshop's (and the warehouse's), so the frontend can look up the product names.
  // Only the ceramic mugs (02-*) are fragile.
  const stockItems = [
    { sku: '01-S-P-00', quantity: 40000, fragile: false },
    { sku: '01-S-P-01', quantity: 15000, fragile: false },
    { sku: '02-L-B-00', quantity: 30000, fragile: true },
    { sku: '02-L-W-00', quantity: 60000, fragile: true },
    { sku: '02-L-W-01', quantity: 20000, fragile: true },
    { sku: '03-L-W-00', quantity: 25000, fragile: false },
    { sku: '03-M-B-00', quantity: 45000, fragile: false },
    { sku: '03-M-B-01', quantity: 10000, fragile: false },
    { sku: '03-M-P-00', quantity: 18000, fragile: false },
    { sku: '03-M-W-00', quantity: 35000, fragile: false },
    { sku: '06-M-B-00', quantity: 22000, fragile: false },
    { sku: '06-M-W-00', quantity: 16000, fragile: false },
  ];
  for (const item of stockItems) {
    await prisma.stock.upsert({
      where: { sku: item.sku },
      update: { quantity: item.quantity, fragile: item.fragile },
      create: item,
    });
  }

  // Expected arrival = today + 14 days + 1 day turnaround, in CET (the sample orders have no delay)
  const arrival = new Date();
  arrival.setUTCDate(arrival.getUTCDate() + 15);
  const dutchTime = arrival.toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' });
  const expectedArrival = dutchTime.replace(' ', 'T').replace(' GMT', '');

  // Orders from before a restart go: the Control Tower starts again without them
  await prisma.orderException.deleteMany();
  await prisma.order.deleteMany();

  // The purchase orders of the Control Tower seed; DHL's seed has the shipment of 100003
  await prisma.order.createMany({
    data: [
      { id: 1, gfuOrderId: 100001, sku: '02-L-W-01', quantity: 8216, statusId: 1, expectedArrival: expectedArrival },
      { id: 2, gfuOrderId: 100002, sku: '06-M-W-00', quantity: 7140, statusId: 2, expectedArrival: expectedArrival },
      { id: 3, gfuOrderId: 100003, sku: '03-M-B-01', quantity: 3340, statusId: 3, expectedArrival: expectedArrival },
      { id: 4, gfuOrderId: 100004, sku: '01-S-P-01', quantity: 8273, statusId: 1, expectedArrival: expectedArrival },
    ],
  });

  console.log('Hong Kong service database seeded successfully.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

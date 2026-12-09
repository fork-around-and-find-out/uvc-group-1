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
  await prisma.product.deleteMany();

  // The order in which each table is created is important as well. Those tables deepest in the hierarchy are created first, or else the tables higher in the hierarchy don't have references to point to.
  // Thus, these tables are created in the exact opposite order in which they were destroyed prior.

  // Product numbers: 01 teddy bear, 02 mug, 03 shirt, 06 cushion. Blanks (-00) are customized; the other variants are pre-made.
  // Titles are at most 50 characters (NFR9), summaries at most 100 (NFR10).
  await prisma.product.createMany({
    data: [
      { sku: '01-S-P-00', title: 'Teddy bear · Small · Pink', summary: 'A soft teddy bear in a shirt printed with your own text and colours.', priceCents: 1500, imagePath: 'images/products/01sp00.jpg', customizable: true },
      { sku: '02-L-W-00', title: 'Mug · Large · White', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, imagePath: 'images/products/02lw00.jpg', customizable: true },
      { sku: '02-L-B-00', title: 'Mug · Large · Black', summary: 'A 330 ml ceramic mug printed with your own text, colours and image.', priceCents: 1800, imagePath: 'images/products/02lb00.jpg', customizable: true },
      { sku: '03-M-W-00', title: 'Shirt · Medium · White', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, imagePath: 'images/products/03mw00.jpg', customizable: true },
      { sku: '03-L-W-00', title: 'Shirt · Large · White', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, imagePath: 'images/products/03lw00.jpg', customizable: true },
      { sku: '03-M-B-00', title: 'Shirt · Medium · Black', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, imagePath: 'images/products/03mb00.jpg', customizable: true },
      { sku: '03-M-P-00', title: 'Shirt · Medium · Pink', summary: 'A cotton shirt printed with your own text, colours and image.', priceCents: 2200, imagePath: 'images/products/03mp00.jpg', customizable: true },
      { sku: '06-M-W-00', title: 'Cushion · Medium · White', summary: 'A soft cushion printed with your own text, colours and image.', priceCents: 2500, imagePath: 'images/products/06mw00.jpg', customizable: true },
      { sku: '06-M-B-00', title: 'Cushion · Medium · Blue', summary: 'A soft cushion printed with your own text, colours and image.', priceCents: 2500, imagePath: 'images/products/06mb00.jpg', customizable: true },
      { sku: '01-S-P-01', title: '"Best Friends Forever" teddy bear', summary: 'A pink teddy bear in a ready-made "Best Friends Forever" shirt.', priceCents: 1700, imagePath: 'images/products/01sp01.jpg', customizable: false },
      { sku: '02-L-W-01', title: '"Best Boss" mug', summary: 'A white 330 ml mug with a ready-made "Best Boss" print.', priceCents: 1600, imagePath: 'images/products/02lw01.jpg', customizable: false },
      { sku: '03-M-B-01', title: '"Give Me Chocolate" shirt', summary: 'A black shirt with a ready-made "Give Me Chocolate" print.', priceCents: 2000, imagePath: 'images/products/03mb01.jpg', customizable: false },
    ],
  });

  await prisma.orderStatus.createMany({
    data: [
      { id: 1, label: "delivered", description: "Order has been delivered succesfully" },
      { id: 2, label: "in transit", description: "Order has been shipped from warehouse and is in transit" },
      { id: 3, label: "processed", description: "Order has not yet been shipped. Warehouse is processing order for shipment" },
      { id: 4, label: "received", description: "Customer confirmed that the order arrived complete and undamaged" },
      { id: 5, label: "issue reported", description: "Customer reported a problem with the order" },
      { id: 6, label: "return requested", description: "Customer requested a return of the order" }
    ]
  });

  await prisma.customer.createMany({
    data: [
      { id: 1, username: 'Lukas', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentlukas@hz.nl', phone: '+310613371337', type: 'B2B' },
      { id: 2, username: 'Tyrone', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studenttyrone@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 3, username: 'Andrei', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentandrei@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 4, username: 'Darina', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentdarina@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 5, username: 'Ula', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentula@hz.nl', phone: '+310613371337', type: 'B2C' },
    ],
  });

  await prisma.order.createMany({
    data: [
      { id: 1, customerId: 1, paymentMethod: "bank-transfer", priceCents: 20000000, statusId: 1 },
      { id: 2, customerId: 3, paymentMethod: "credit-card", priceCents: 2000, statusId: 2 },
      { id: 3, customerId: 4, paymentMethod: "wero", priceCents: 5000, statusId: 3 }
    ]
  });

  await prisma.orderPart.createMany({
    data: [
      { id: 1, orderId: 1, sku: '02-L-W-00', quantity: 20000 },
      { id: 2, orderId: 2, sku: '03-M-B-00', quantity: 1 },
      { id: 3, orderId: 3, sku: '01-S-P-00', quantity: 5 }
    ]
  });

  // US-031 (#164): pre-made products sold over the last 12 months, about two orders a week,
  // so the sales trends in the Control Tower show numbers for every period
  const HISTORY_SKUS = ['02-L-W-01', '03-M-B-01', '01-S-P-01', '02-L-W-01', '03-M-B-01', '02-L-W-01'];
  const PRICES: Record<string, number> = { '01-S-P-01': 1700, '02-L-W-01': 1600, '03-M-B-01': 2000 };
  const DAY_MS = 24 * 60 * 60 * 1000;
  const HISTORY_ORDERS = 110;
  const history = Array.from({ length: HISTORY_ORDERS }, (_, i) => {
    const sku = HISTORY_SKUS[i % HISTORY_SKUS.length];
    const quantity = 1 + ((i * 7) % 5);
    const daysAgo = i * 3 + 1;
    return { id: 4 + i, sku, quantity, daysAgo, customerId: 1 + (i % 5), priceCents: PRICES[sku] * quantity };
  });
  await prisma.order.createMany({
    data: history.map(({ id, customerId, priceCents, daysAgo }) => ({
      id,
      customerId,
      paymentMethod: 'credit-card',
      priceCents,
      // Delivered after two weeks; newer orders are still in transit
      statusId: daysAgo > 14 ? 1 : 2,
      createdAt: new Date(Date.now() - daysAgo * DAY_MS),
    })),
  });
  await prisma.orderPart.createMany({
    data: history.map(({ id, sku, quantity }) => ({ id, orderId: id, sku, quantity })),
  });

  await prisma.orderPartText.createMany({
    data: [
      { id: 1, orderPartId: 1, color: "white", size: "L", text: "Best Boss" },
      { id: 2, orderPartId: 2, color: "black", size: "M", text: "Give Me Chocolate" },
      { id: 3, orderPartId: 3, color: "pink", size: "S", text: "Best Friends Forever" }
    ]
  });

  await prisma.image.createMany({
    data: [
      { id: 1, orderPartId: 1, path: 'images/02lw00.jpg' },
      { id: 2, orderPartId: 2, path: 'images/03mb00.jpg' },
      { id: 3, orderPartId: 3, path: 'images/01sp00.jpg' }
    ]
  });

  await prisma.orderDefect.createMany({
    data: [
      { id: 1, label: "Damaged" },
      { id: 2, label: "Not Received" },
      { id: 3, label: "Incorrect Quantity" },
      { id: 4, label: "Return" }
    ]
  });

  await prisma.orderReport.createMany({
    data: [
      { orderPartId: 1, orderDefectId: 1, additionalInfo: "20 out of 20000 coffee cups arrived completely shattered." }
    ]
  });

  console.log('Database seeded successfully.');
  console.log('Created 12 products.');
  console.log('Created 6 order statuses.');
  console.log('Created 5 customers.');
  console.log(`Created ${3 + HISTORY_ORDERS} orders.`);
  console.log(`Created ${3 + HISTORY_ORDERS} order parts.`);
  console.log('Created 3 order part texts.');
  console.log('Created 3 images.');
  console.log('Created 4 order defects.')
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
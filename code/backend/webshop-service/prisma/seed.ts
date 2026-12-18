import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// A date N hours from now, like the other services' seeds
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

// Every service's seed has the same orders, at the same stage of the flow; the Control Tower's seed has each of their
// status changes. When nothing is delayed, an order reaches the customer this many hours after the webshop handed it
// to the warehouse ('processed'). The other seeds count with the same hours.
const DELIVERED_AFTER_HOURS = 94;

// Where each customer has their orders delivered. PRINTZ asks the webshop for it when it books DHL to the customer.
const DELIVERY_ADDRESSES: Record<number, string> = {
  1: 'Lukas, Stationsstraat 12, 4331 JA Middelburg, Netherlands',
  2: 'Tyrone, Molenweg 8, 4381 AB Vlissingen, Netherlands',
  3: 'Andrei, Kerkstraat 21, 4461 HD Goes, Netherlands',
  4: 'Darina, Havenplein 3, 4301 AC Zierikzee, Netherlands',
  5: 'Ula, Dorpsstraat 45, 4325 BC Renesse, Netherlands',
};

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

  // The statuses in the order an order goes through them. The first three are the webshop's own: 'processed' is
  // the last one and hands the order to the warehouse. delay is the days a status adds to the expected delivery.
  // The ids stay as they were before 'placed' and 'payment delayed' were added, so other branches' data keeps its meaning.
  await prisma.orderStatus.createMany({
    data: [
      { id: 7, label: "placed", description: "The customer placed the order; the webshop is waiting for the payment", delay: 0 },
      { id: 8, label: "payment delayed", description: "The payment hasn't arrived yet, so the order waits at the webshop", delay: 2 },
      { id: 3, label: "processed", description: "Order is being prepared and is not on its way to the customer yet", delay: 0 },
      { id: 2, label: "in transit", description: "Order has been shipped and is on its way to the customer", delay: 0 },
      { id: 1, label: "delivered", description: "Order has been delivered succesfully", delay: 0 },
      { id: 4, label: "received", description: "Customer confirmed that the order arrived complete and undamaged", delay: 0 },
      { id: 5, label: "issue reported", description: "Customer reported a problem with the order", delay: 0 },
      { id: 6, label: "return requested", description: "Customer requested a return of the order", delay: 0 }
    ]
  });

  await prisma.customer.createMany({
    data: [
      { id: 1, username: 'Lukas', passwordHash: '$2a$12$KnSmDI.VHCb3giJ.ZaPKwe.jUUAkVtObm6HEUgWv5HEsuLJCE1aM2', email: 'studentlukas@hz.nl', phone: '+310613371337', type: 'B2B' },
      { id: 2, username: 'Tyrone', passwordHash: '$2a$12$KnSmDI.VHCb3giJ.ZaPKwe.jUUAkVtObm6HEUgWv5HEsuLJCE1aM2', email: 'studenttyrone@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 3, username: 'Andrei', passwordHash: '$2a$12$KnSmDI.VHCb3giJ.ZaPKwe.jUUAkVtObm6HEUgWv5HEsuLJCE1aM2', email: 'studentandrei@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 4, username: 'Darina', passwordHash: '$2a$12$KnSmDI.VHCb3giJ.ZaPKwe.jUUAkVtObm6HEUgWv5HEsuLJCE1aM2', email: 'studentdarina@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 5, username: 'Ula', passwordHash: '$2a$12$KnSmDI.VHCb3giJ.ZaPKwe.jUUAkVtObm6HEUgWv5HEsuLJCE1aM2', email: 'studentula@hz.nl', phone: '+310613371337', type: 'B2C' },
    ],
  });

  // The same three orders the other services' seeds have, at the same stage. All three are still on their way, so none
  // is delivered yet. Their expected deliveries are the Control Tower seed's: DELIVERED_AFTER_HOURS after the hand-over.
  // - Order 1 was paid by bank transfer: the staff saw the payment 8 hours ago, the warehouse has packed it and DHL is
  //   booked to take it to PRINTZ.
  // - Order 2 was paid by card 70 hours ago; PRINTZ printed it and DHL left with it to the customer a day ago.
  // - Order 3 was paid with Wero 26 hours ago. The warehouse had no white cushions left, so it waits for the ones
  //   Hong Kong makes (15 days), and goes on from there.
  await prisma.order.createMany({
    data: [
      { id: 1, customerId: 1, customerType: "B2B", paymentMethod: "bank-transfer", priceCents: 36000000, statusId: 3, createdAt: hoursFromNow(-30), estimatedDelivery: hoursFromNow(-8 + DELIVERED_AFTER_HOURS), deliveryAddress: DELIVERY_ADDRESSES[1] },
      { id: 2, customerId: 3, customerType: "B2C", paymentMethod: "credit-card", priceCents: 2200, statusId: 2, createdAt: hoursFromNow(-70), estimatedDelivery: hoursFromNow(-70 + DELIVERED_AFTER_HOURS), deliveryAddress: DELIVERY_ADDRESSES[3] },
      { id: 3, customerId: 4, customerType: "B2C", paymentMethod: "wero", priceCents: 12500, statusId: 3, createdAt: hoursFromNow(-26), estimatedDelivery: hoursFromNow(-26 + 15 * 24 + DELIVERED_AFTER_HOURS), deliveryAddress: DELIVERY_ADDRESSES[4] }
    ]
  });

  await prisma.orderPart.createMany({
    data: [
      { id: 1, orderId: 1, sku: '02-L-W-00', quantity: 20000 },
      { id: 2, orderId: 2, sku: '03-M-B-00', quantity: 1 },
      { id: 3, orderId: 3, sku: '06-M-W-00', quantity: 5 }
    ]
  });

  // US-031 (#164): pre-made products sold over the last 12 months, about two orders a week,
  // so the sales trends in the Control Tower show numbers for every period.
  // They went through the whole flow and are delivered: the Control Tower, the warehouse, DHL and PRINTZ have them too,
  // made with the same formula (keep it the same in their seeds). The newest was ordered 4 days ago, so DHL had the
  // time to deliver it (DELIVERED_AFTER_HOURS).
  const HISTORY_SKUS = ['02-L-W-01', '03-M-B-01', '01-S-P-01', '02-L-W-01', '03-M-B-01', '02-L-W-01'];
  const PRICES: Record<string, number> = { '01-S-P-01': 1700, '02-L-W-01': 1600, '03-M-B-01': 2000 };
  const DAY_MS = 24 * 60 * 60 * 1000;
  const HISTORY_ORDERS = 110;
  const history = Array.from({ length: HISTORY_ORDERS }, (_, i) => {
    const sku = HISTORY_SKUS[i % HISTORY_SKUS.length];
    const quantity = 1 + ((i * 7) % 5);
    const daysAgo = i * 3 + 4;
    return { id: 4 + i, sku, quantity, daysAgo, customerId: 1 + (i % 5), priceCents: PRICES[sku] * quantity };
  });
  await prisma.order.createMany({
    data: history.map(({ id, customerId, priceCents, daysAgo }) => ({
      id,
      customerId,
      // As the customers above: only customer 1 is a business
      customerType: customerId === 1 ? 'B2B' : 'B2C',
      // Paid straight away, so the webshop handed it to the warehouse when it was placed
      paymentMethod: 'credit-card',
      priceCents,
      // Delivered: DHL's shipment to the customer is delivered, and the webshop reads that from DHL
      statusId: 1,
      createdAt: new Date(Date.now() - daysAgo * DAY_MS),
      estimatedDelivery: new Date(Date.now() - daysAgo * DAY_MS + DELIVERED_AFTER_HOURS * 60 * 60 * 1000),
      deliveryAddress: DELIVERY_ADDRESSES[customerId],
    })),
  });
  await prisma.orderPart.createMany({
    data: history.map(({ id, sku, quantity }) => ({ id, orderId: id, sku, quantity })),
  });

  await prisma.orderPartText.createMany({
    data: [
      { id: 1, orderPartId: 1, color: "white", size: "L", text: "Best Boss" },
      { id: 2, orderPartId: 2, color: "black", size: "M", text: "Give Me Chocolate" },
      { id: 3, orderPartId: 3, color: "pink", size: "M", text: "Best Friends Forever" }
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

  console.log('Database seeded successfully.');
  console.log('Created 12 products.');
  console.log('Created 8 order statuses.');
  console.log('Created 5 customers.');
  console.log(`Created ${3 + HISTORY_ORDERS} orders.`);
  console.log(`Created ${3 + HISTORY_ORDERS} order parts.`);
  console.log('Created 3 order part texts.');
  console.log('Created 3 images.');
  console.log('Created 4 order defects.')
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

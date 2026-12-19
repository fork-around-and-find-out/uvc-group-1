import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./data/database.sqlite",
});
const prisma = new PrismaClient({ adapter });

// Fixed ids so orders can reference them and re-running the seed is stable.
// The lowest id is the status every new order starts at: 'pickup planned', DHL is booked but hasn't collected it (#269)
const statuses = [
  { id: 1, label: "pickup planned", description: "Order is booked, DHL will pick it up", delayDays: 0 },
  { id: 2, label: "picked up",   description: "Order received, waiting to be processed", delayDays: 0 },
  { id: 3, label: "processing", description: "Order is being processed",                delayDays: 0 },
  { id: 4, label: "in transit",    description: "Order has left the warehouse",            delayDays: 0 },
  { id: 5, label: "staff shortage",  description: "Order will be shipped when staff is available",         delayDays: 2 },
  { id: 6, label: "road accident",  description: "Order will be shipped when another vehicle is available",         delayDays: 1 },
  { id: 7, label: "stuck in customs",  description: "Order will be delivered when cleared from customs",         delayDays: 1 },
  { id: 8, label: "delivered",  description: "Order delivered to the customer",         delayDays: 0 },
];

// Orders 1 and 2 and purchase order 100003 of the Control Tower seed (its ids are the GFU order ids), so every DHL
// status change shows up in the Control Tower. Each is on the route leg DHL drives for it next.
// The weights are 250 g per product, as the services that book DHL calculate them.
const DAY_MS = 24 * 60 * 60 * 1000;
const orders = [
  // Control Tower: PICKING at the warehouse; DHL takes it to PRINTZ once it is packed: 20,000 mugs
  { gfuOrderId: 1, route: "warehouse - PRINTZ", statusId: 1, weightGrams: 5000000, heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200, fragile: false },
  // Control Tower: IN_TRANSIT with DHL, on its way to the customer: 1 shirt. Picked up a day ago, so it arrives tomorrow
  { gfuOrderId: 2, route: "PRINTZ - customer", statusId: 4, weightGrams: 250, heightMillimeters: 400, widthMillimeters: 600, depthMillimeters: 400, fragile: true, pickupDate: new Date(Date.now() - DAY_MS) },
  // A purchase order that is ready in Hong Kong: 3340 shirts for the warehouse
  { gfuOrderId: 100003, route: "Hong Kong - warehouse", statusId: 1, weightGrams: 835000, heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200, fragile: false },
];

async function main() {
  // Clear children before parents because of the foreign key
  await prisma.order.deleteMany();
  await prisma.status.deleteMany();

  await prisma.status.createMany({ data: statuses });
  await prisma.order.createMany({ data: orders });

  console.log(`Seeded ${statuses.length} statuses and ${orders.length} orders`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
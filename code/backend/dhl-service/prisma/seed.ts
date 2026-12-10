import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

// Fixed ids so orders can reference them and re-running the seed is stable
const statuses = [
  { id: 1, label: "picked up",   description: "Order received, waiting to be processed", delayDays: 0 },
  { id: 2, label: "processing", description: "Order is being processed",                delayDays: 0 },
  { id: 3, label: "in transit",    description: "Order has left the warehouse",            delayDays: 0 },
  { id: 4, label: "staff shortage",  description: "Order will be shipped when staff is available",         delayDays: 2 },
  { id: 5, label: "road accident",  description: "Order will be shipped when another vehicle is available",         delayDays: 1 },
  { id: 6, label: "stuck in customs",  description: "Order will be delivered when cleared from customs",         delayDays: 1 },
  { id: 7, label: "delivered",  description: "Order delivered to the customer",         delayDays: 0 },
];

const routes = ["Hong Kong - warehouse", "warehouse - PRINTZ", "PRINTZ - customer"];

const ORDER_COUNT = 25;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Random whole number between min and max, both inclusive
function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

async function main() {
  // Clear children before parents because of the foreign key
  await prisma.order.deleteMany();
  await prisma.status.deleteMany();

  await prisma.status.createMany({ data: statuses });

  const orders = Array.from({ length: ORDER_COUNT }, (_, i) => ({
    gfuOrderId: 100000 + i + 1,
    route: pick(routes),
    statusId: pick(statuses).id,
    weightGrams: randomInt(100, 25000),     // 0.1 – 25 kg
    heightMillimeters: randomInt(10, 1000), // 1 – 100 cm
    widthMillimeters: randomInt(10, 1000),
    depthMillimeters: randomInt(10, 1000),
    fragile: Math.random() < 0.3, // about one in three orders
  }));

  // The order the Control Tower seed has with DHL (order 2, IN_TRANSIT), so its status changes show up
  // in the Control Tower. The other orders don't exist there, so the Control Tower rejects their changes.
  const controlTowerOrder = {
    gfuOrderId: 2,
    route: "warehouse - PRINTZ",
    statusId: 3, // in transit
    weightGrams: 1200,
    heightMillimeters: 300,
    widthMillimeters: 200,
    depthMillimeters: 150,
    fragile: false,
  };

  await prisma.order.createMany({ data: [controlTowerOrder, ...orders] });

  console.log(`Seeded ${statuses.length} statuses and ${orders.length + 1} orders`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
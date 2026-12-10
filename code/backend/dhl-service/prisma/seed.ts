import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

// Fixed ids so orders can reference them and re-running the seed is stable
const statuses = [
  { id: 1, label: "received",   description: "Order received, waiting to be processed", delayDays: 0 },
  { id: 2, label: "processing", description: "Order is being processed",                delayDays: 5 },
  { id: 3, label: "shipped",    description: "Order has left the warehouse",            delayDays: 30 },
  { id: 4, label: "delivered",  description: "Order delivered to the customer",         delayDays: 60 },
  { id: 5, label: "cancelled",  description: "Order was cancelled",                     delayDays: 0 },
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
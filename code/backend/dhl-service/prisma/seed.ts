import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

// Fixed ids so orders can reference them and re-running the seed is stable
const statuses = [
  { id: 1, label: "received",   description: "Order received, waiting to be processed", delay: 0 },
  { id: 2, label: "processing", description: "Order is being processed",                delay: 5 },
  { id: 3, label: "shipped",    description: "Order has left the warehouse",            delay: 30 },
  { id: 4, label: "delivered",  description: "Order delivered to the customer",         delay: 60 },
  { id: 5, label: "cancelled",  description: "Order was cancelled",                     delay: 0 },
];

const routes = ["Hong Kong - warehouse", "warehouse - PRINTZ", "PRINTZ - customer"];

const ORDER_COUNT = 25;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Random float between min and max, rounded to `decimals` places
function randomFloat(min: number, max: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((min + Math.random() * (max - min)) * factor) / factor;
}

async function main() {
  // Clear children before parents because of the foreign key
  await prisma.order.deleteMany();
  await prisma.status.deleteMany();

  await prisma.status.createMany({ data: statuses });

  const orders = Array.from({ length: ORDER_COUNT }, (_, i) => ({
    gfuOrderId: 100000 + i + 1,
    route: pick(routes),
    status: pick(statuses).id,
    weight: randomFloat(0.1, 25, 2), // kg
    height: randomFloat(1, 100),     // cm
    width: randomFloat(1, 100),      // cm
    depth: randomFloat(1, 100),      // cm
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
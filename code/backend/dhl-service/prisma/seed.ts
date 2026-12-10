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
  // A delay is a status: while an order is delayed, its expected delivery date moves back by delayDays
  { id: 6, label: "delayed",    description: "Order is delayed",                        delayDays: 2 },
];

// Statuses an order only gets after DHL picked it up, so those orders have a pickup date
const PICKED_UP_STATUS_IDS = [3, 4, 6];

const routes = ["Hong Kong - warehouse", "warehouse - PRINTZ", "PRINTZ - customer"];

const ORDER_COUNT = 25;

// Blank items on their way from the warehouse to PRINTZ. They share the GFU order id with the PRINTZ seed orders (1-4),
// which is how PRINTZ orders and DHL shipments are linked
const BLANK_ITEMS_ROUTE = "warehouse - PRINTZ";
const blankItemShipments = [
  { gfuOrderId: 1, statusId: 1, pickedUpDaysAgo: null }, // not picked up yet: no expected delivery date
  { gfuOrderId: 2, statusId: 3, pickedUpDaysAgo: 0 },    // shipped today: expected tomorrow
  { gfuOrderId: 3, statusId: 6, pickedUpDaysAgo: 0 },    // delayed: expected 2 days later than that
  { gfuOrderId: 4, statusId: 4, pickedUpDaysAgo: 1 },    // delivered
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Random whole number between min and max, both inclusive
function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

// Today at midnight UTC plus the given number of days (negative for the past)
function daysFromToday(days: number): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

async function main() {
  // Clear children before parents because of the foreign key
  await prisma.order.deleteMany();
  await prisma.status.deleteMany();

  await prisma.status.createMany({ data: statuses });

  const orders = Array.from({ length: ORDER_COUNT }, (_, i) => {
    const statusId = pick(statuses).id;
    return {
      gfuOrderId: 100000 + i + 1,
      route: pick(routes),
      statusId,
      weightGrams: randomInt(100, 25000),     // 0.1 – 25 kg
      heightMillimeters: randomInt(10, 1000), // 1 – 100 cm
      widthMillimeters: randomInt(10, 1000),
      depthMillimeters: randomInt(10, 1000),
      pickupDate: PICKED_UP_STATUS_IDS.includes(statusId) ? daysFromToday(-randomInt(0, 10)) : null,
      fragile: Math.random() < 0.3, // about one in three orders
    };
  });

  const shipments = blankItemShipments.map(({ pickedUpDaysAgo, ...shipment }) => ({
    ...shipment,
    route: BLANK_ITEMS_ROUTE,
    weightGrams: randomInt(500, 5000),
    heightMillimeters: randomInt(100, 400),
    widthMillimeters: randomInt(100, 400),
    depthMillimeters: randomInt(100, 400),
    pickupDate: pickedUpDaysAgo === null ? null : daysFromToday(-pickedUpDaysAgo),
  }));

  await prisma.order.createMany({ data: [...orders, ...shipments] });

  console.log(`Seeded ${statuses.length} statuses, ${orders.length} orders and ${shipments.length} blank-item shipments to PRINTZ`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
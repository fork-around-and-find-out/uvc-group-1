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
const PICKED_UP = 1;
const IN_TRANSIT = 3;
const DELIVERED = 7;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

// The parcel the warehouse and PRINTZ book for a number of products: 250 g each, up to 40 in a box, more on a pallet
const parcelFor = (products: number) => ({
  weightGrams: products * 250,
  ...(products <= 40
    ? { heightMillimeters: 400, widthMillimeters: 600, depthMillimeters: 400 }
    : { heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200 }),
});
// Only the ceramic mugs (02) are fragile, as in the warehouse's stock
const isFragile = (sku: string) => sku.startsWith("02-");

// The webshop seed's delivery addresses, which PRINTZ sends along when it books the last leg
const DELIVERY_ADDRESSES: Record<number, string> = {
  1: "Lukas, Stationsstraat 12, 4331 JA Middelburg, Netherlands",
  2: "Tyrone, Molenweg 8, 4381 AB Vlissingen, Netherlands",
  3: "Andrei, Kerkstraat 21, 4461 HD Goes, Netherlands",
  4: "Darina, Havenplein 3, 4301 AC Zierikzee, Netherlands",
  5: "Ula, Dorpsstraat 45, 4325 BC Renesse, Netherlands",
};

// The shipments of the orders and purchase orders of the Control Tower seed (its ids are the GFU order ids), at the
// same stage as there, so every DHL status change shows up in the Control Tower. DHL collects a shipment 2 hours after
// it was booked (the pickup date) and needs a day to PRINTZ and 2 days to the customer: 6 and 46 hours after the
// webshop handed the order to the warehouse, as in the Control Tower seed.
const orders = [
  // Order 1: the warehouse has packed it, so DHL is booked to take the 20,000 mugs to PRINTZ but hasn't collected them yet
  { gfuOrderId: 1, route: "warehouse - PRINTZ", statusId: PICKED_UP, ...parcelFor(20000), fragile: true },
  // Order 2 (handed over 70 hours ago): DHL brought its shirt to PRINTZ, and left with it to the customer a day ago,
  // so it arrives tomorrow
  { gfuOrderId: 2, route: "warehouse - PRINTZ", statusId: DELIVERED, ...parcelFor(1), fragile: false, pickupDate: hoursFromNow(-70 + 6) },
  {
    gfuOrderId: 2, route: "PRINTZ - customer", statusId: IN_TRANSIT, ...parcelFor(1), fragile: false,
    pickupDate: hoursFromNow(-70 + 46), deliveryAddress: DELIVERY_ADDRESSES[3],
  },
  // Purchase order 100003 is ready in Hong Kong: 3278 shirts for the warehouse, on the standard pallet Hong Kong books
  {
    gfuOrderId: 100003, route: "Hong Kong - warehouse", statusId: PICKED_UP, weightGrams: 3278 * 250,
    heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200, fragile: false,
  },
  // Orders 4-113: the webshop seed's history orders, made with the same formula (keep it the same there). Both of
  // their shipments are delivered.
  ...Array.from({ length: 110 }, (_, i) => {
    const handedOverAt = Date.now() - (i * 3 + 4) * DAY_MS;
    const sku = ["02-L-W-01", "03-M-B-01", "01-S-P-01", "02-L-W-01", "03-M-B-01", "02-L-W-01"][i % 6];
    const shipment = { gfuOrderId: 4 + i, statusId: DELIVERED, ...parcelFor(1 + ((i * 7) % 5)), fragile: isFragile(sku) };
    return [
      { ...shipment, route: "warehouse - PRINTZ", pickupDate: new Date(handedOverAt + 6 * HOUR_MS) },
      {
        ...shipment, route: "PRINTZ - customer", pickupDate: new Date(handedOverAt + 46 * HOUR_MS),
        deliveryAddress: DELIVERY_ADDRESSES[1 + (i % 5)],
      },
    ];
  }).flat(),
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

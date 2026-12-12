-- Every order keeps the type (B2C or B2B) its customer had when it was placed (US-007).
-- Existing orders get their customer's current type (changed by hand from Prisma's generated copy).
-- The copy keeps delivery_address, which add_order_delivery_address added just before.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer_id" INTEGER NOT NULL,
    "customer_type" TEXT NOT NULL,
    "payment_method" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "status_id" INTEGER NOT NULL,
    "estimated_delivery_time" DATETIME,
    "delivery_address" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("created_at", "customer_id", "customer_type", "delivery_address", "estimated_delivery_time", "id", "payment_method", "price_cents", "status_id", "updated_at") SELECT "orders"."created_at", "orders"."customer_id", "customers"."type", "orders"."delivery_address", "orders"."estimated_delivery_time", "orders"."id", "orders"."payment_method", "orders"."price_cents", "orders"."status_id", "orders"."updated_at" FROM "orders" JOIN "customers" ON "customers"."id" = "orders"."customer_id";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");
CREATE INDEX "orders_status_id_idx" ON "orders"("status_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

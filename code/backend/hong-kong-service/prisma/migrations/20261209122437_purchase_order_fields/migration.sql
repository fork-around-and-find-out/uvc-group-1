-- Purchase order fields (US-017). Orders that already exist get placeholder values
-- (no SKU, quantity 0, expected today) so this also runs on a database that holds orders;
-- the seed fills in the sample orders.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_order_statuses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay" INTEGER NOT NULL,
    "received" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_order_statuses" ("delay", "description", "id", "label") SELECT "delay", "description", "id", "label" FROM "order_statuses";
DROP TABLE "order_statuses";
ALTER TABLE "new_order_statuses" RENAME TO "order_statuses";
CREATE UNIQUE INDEX "order_statuses_label_key" ON "order_statuses"("label");
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "expected_arrival" DATETIME NOT NULL,
    "status_id" INTEGER NOT NULL,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("gfu_order_id", "id", "status_id", "sku", "quantity", "expected_arrival") SELECT "gfu_order_id", "id", "status_id", '', 0, CURRENT_TIMESTAMP FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE UNIQUE INDEX "orders_gfu_order_id_key" ON "orders"("gfu_order_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

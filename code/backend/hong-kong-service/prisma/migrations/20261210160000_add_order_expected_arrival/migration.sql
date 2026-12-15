-- Add orders.delay_days (0 for every existing order) and orders.expected_arrival
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "requested_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delay_days" INTEGER NOT NULL DEFAULT 0,
    "expected_arrival" TEXT,
    "status_id" INTEGER NOT NULL,
    CONSTRAINT "orders_sku_fkey" FOREIGN KEY ("sku") REFERENCES "stock" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("gfu_order_id", "id", "quantity", "requested_date", "sku", "status_id") SELECT "gfu_order_id", "id", "quantity", "requested_date", "sku", "status_id" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE UNIQUE INDEX "orders_gfu_order_id_key" ON "orders"("gfu_order_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


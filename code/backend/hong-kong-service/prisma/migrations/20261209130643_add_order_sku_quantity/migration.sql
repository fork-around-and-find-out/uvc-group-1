/*
  Warnings:

  - Added the required columns `sku` (FK to stock) and `quantity` to the `orders` table.
  - Existing orders cannot be backfilled, so they are dropped. Re-run the seed afterwards.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status_id" INTEGER NOT NULL,
    CONSTRAINT "orders_sku_fkey" FOREIGN KEY ("sku") REFERENCES "stock" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Existing orders have no sku/quantity to backfill, so they are discarded (re-run the seed).
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE UNIQUE INDEX "orders_gfu_order_id_key" ON "orders"("gfu_order_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

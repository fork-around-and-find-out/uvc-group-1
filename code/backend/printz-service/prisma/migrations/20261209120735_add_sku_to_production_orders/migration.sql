-- US-012 (#145): every production order records the SKU it prints, so it can be traced to its customer order and product.
-- Existing rows get a placeholder SKU, so the migration also runs on a database that already has orders.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_printz_order" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    CONSTRAINT "printz_order_status_fkey" FOREIGN KEY ("status") REFERENCES "printz_status" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_printz_order" ("id", "gfu_order_id", "sku", "status") SELECT "id", "gfu_order_id", 'UNKNOWN', "status" FROM "printz_order";
DROP TABLE "printz_order";
ALTER TABLE "new_printz_order" RENAME TO "printz_order";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

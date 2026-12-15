-- US-014: B2B production orders come before B2C orders, then by the date the customer ordered.
-- SQLite cannot add a column with a non-constant default (ordered_at), so the table is rebuilt.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_printz_order" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "fragile" BOOLEAN NOT NULL DEFAULT false,
    "customer_type" TEXT NOT NULL DEFAULT 'B2C',
    "ordered_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" INTEGER NOT NULL,
    CONSTRAINT "printz_order_status_fkey" FOREIGN KEY ("status") REFERENCES "printz_status" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_printz_order" ("fragile", "gfu_order_id", "id", "sku", "status") SELECT "fragile", "gfu_order_id", "id", "sku", "status" FROM "printz_order";
DROP TABLE "printz_order";
ALTER TABLE "new_printz_order" RENAME TO "printz_order";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

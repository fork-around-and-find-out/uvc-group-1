-- Add the author and the delay to every purchase order status change
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_purchase_order_status_changes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "purchase_order_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "changed_at" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT 'Hong Kong',
    "delay_days" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "purchase_order_status_changes_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_purchase_order_status_changes" ("changed_at", "id", "purchase_order_id", "status") SELECT "changed_at", "id", "purchase_order_id", "status" FROM "purchase_order_status_changes";
DROP TABLE "purchase_order_status_changes";
ALTER TABLE "new_purchase_order_status_changes" RENAME TO "purchase_order_status_changes";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Rename orders.status -> status_id and statuses.delay -> delay_days (PR #131 review), keeping existing data
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "route" TEXT NOT NULL,
    "status_id" INTEGER NOT NULL,
    "weight_grams" INTEGER NOT NULL,
    "height_millimeters" INTEGER NOT NULL,
    "width_millimeters" INTEGER NOT NULL,
    "depth_millimeters" INTEGER NOT NULL,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("depth_millimeters", "gfu_order_id", "height_millimeters", "id", "route", "status_id", "weight_grams", "width_millimeters") SELECT "depth_millimeters", "gfu_order_id", "height_millimeters", "id", "route", "status", "weight_grams", "width_millimeters" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE TABLE "new_statuses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay_days" INTEGER NOT NULL
);
INSERT INTO "new_statuses" ("delay_days", "description", "id", "label") SELECT "delay", "description", "id", "label" FROM "statuses";
DROP TABLE "statuses";
ALTER TABLE "new_statuses" RENAME TO "statuses";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


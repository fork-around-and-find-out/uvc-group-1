/*
  Warnings:

  - You are about to alter the column `depth_millimeters` on the `orders` table. The data in that column could be lost. The data in that column will be cast from `Float` to `Int`.
  - You are about to alter the column `height_millimeters` on the `orders` table. The data in that column could be lost. The data in that column will be cast from `Float` to `Int`.
  - You are about to alter the column `weight_grams` on the `orders` table. The data in that column could be lost. The data in that column will be cast from `Float` to `Int`.
  - You are about to alter the column `width_millimeters` on the `orders` table. The data in that column could be lost. The data in that column will be cast from `Float` to `Int`.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "route" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "weight_grams" INTEGER NOT NULL,
    "height_millimeters" INTEGER NOT NULL,
    "width_millimeters" INTEGER NOT NULL,
    "depth_millimeters" INTEGER NOT NULL,
    CONSTRAINT "orders_status_fkey" FOREIGN KEY ("status") REFERENCES "statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("depth_millimeters", "gfu_order_id", "height_millimeters", "id", "route", "status", "weight_grams", "width_millimeters") SELECT "depth_millimeters", "gfu_order_id", "height_millimeters", "id", "route", "status", "weight_grams", "width_millimeters" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

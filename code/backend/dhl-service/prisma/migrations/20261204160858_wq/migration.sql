/*
  Warnings:

  - You are about to drop the column `depth` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `height` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `weight` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `width` on the `orders` table. All the data in the column will be lost.
  - Added the required column `depth_millimeters` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `height_millimeters` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `weight_grams` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `width_millimeters` to the `orders` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "route" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "weight_grams" REAL NOT NULL,
    "height_millimeters" REAL NOT NULL,
    "width_millimeters" REAL NOT NULL,
    "depth_millimeters" REAL NOT NULL,
    CONSTRAINT "orders_status_fkey" FOREIGN KEY ("status") REFERENCES "statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("gfu_order_id", "id", "route", "status") SELECT "gfu_order_id", "id", "route", "status" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

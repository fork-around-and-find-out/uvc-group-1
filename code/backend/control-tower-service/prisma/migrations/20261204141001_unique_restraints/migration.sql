/*
  Warnings:

  - You are about to drop the column `currentOwner` on the `orders` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[username]` on the table `control_tower_staff` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `current_owner` to the `orders` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer" INTEGER NOT NULL,
    "current_owner" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "estimated_delivery_time" DATETIME NOT NULL,
    CONSTRAINT "orders_current_owner_fkey" FOREIGN KEY ("current_owner") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_orders" ("customer", "estimated_delivery_time", "id", "status") SELECT "customer", "estimated_delivery_time", "id", "status" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE TABLE "new_status_changes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "author" INTEGER NOT NULL,
    "previous_status" TEXT NOT NULL,
    "new_status" TEXT NOT NULL,
    "changed_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "status_changes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "status_changes_author_fkey" FOREIGN KEY ("author") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_status_changes" ("author", "changed_at", "id", "new_status", "order_id", "previous_status") SELECT "author", "changed_at", "id", "new_status", "order_id", "previous_status" FROM "status_changes";
DROP TABLE "status_changes";
ALTER TABLE "new_status_changes" RENAME TO "status_changes";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "control_tower_staff_username_key" ON "control_tower_staff"("username");

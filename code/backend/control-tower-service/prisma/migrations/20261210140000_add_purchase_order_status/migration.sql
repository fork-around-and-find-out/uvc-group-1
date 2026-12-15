-- Add the current status of a purchase order and the history of its status changes
-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN "status" TEXT;
-- CreateTable
CREATE TABLE "purchase_order_status_changes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "purchase_order_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "changed_at" TEXT NOT NULL,
    CONSTRAINT "purchase_order_status_changes_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

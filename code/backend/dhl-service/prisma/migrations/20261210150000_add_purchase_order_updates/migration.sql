-- Add the purchase_order_updates table: the status updates Hong Kong sends about its purchase orders
-- CreateTable
CREATE TABLE "purchase_order_updates" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "changed_at" TEXT NOT NULL
);

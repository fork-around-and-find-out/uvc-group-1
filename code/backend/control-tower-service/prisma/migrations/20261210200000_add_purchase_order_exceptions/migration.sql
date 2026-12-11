-- Add purchase_order_exceptions: the problems Hong Kong reports on a purchase order
-- CreateTable
CREATE TABLE "purchase_order_exceptions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "purchase_order_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay_days" INTEGER NOT NULL,
    "reported_at" TEXT NOT NULL,
    CONSTRAINT "purchase_order_exceptions_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);


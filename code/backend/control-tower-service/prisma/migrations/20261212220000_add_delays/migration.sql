-- Add delays: every delay a service reported on an order, or on a purchase order it waits for
-- CreateTable
CREATE TABLE "delays" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "purchase_order_id" INTEGER,
    "author" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "reason" TEXT,
    "reported_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "delays_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "delays_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

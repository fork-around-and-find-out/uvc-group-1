-- Add order_exceptions: the problems Hong Kong reports on an order
-- CreateTable
CREATE TABLE "order_exceptions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay_days" INTEGER NOT NULL,
    "reported_at" TEXT NOT NULL,
    CONSTRAINT "order_exceptions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);


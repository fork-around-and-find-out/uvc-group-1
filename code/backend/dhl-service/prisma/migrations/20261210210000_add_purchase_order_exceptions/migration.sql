-- Add purchase_order_exceptions: the problems Hong Kong reports on a purchase order
-- CreateTable
CREATE TABLE "purchase_order_exceptions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay_days" INTEGER NOT NULL,
    "reported_at" TEXT NOT NULL,
    "expected_arrival" TEXT
);


-- Add purchase_orders.expected_arrival, empty until Hong Kong sends a date
-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN "expected_arrival" TEXT;


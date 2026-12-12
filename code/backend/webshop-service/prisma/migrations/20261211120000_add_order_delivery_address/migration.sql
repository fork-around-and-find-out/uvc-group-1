-- Delivery address of an order, filled in at checkout; empty for older orders
-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delivery_address" TEXT;

-- Add purchase_orders.order_id: the customer order that waits for the stock, empty when it only refills the stock
-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN "order_id" INTEGER;

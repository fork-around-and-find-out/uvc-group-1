-- Delivery address of a parcel to the customer; empty on the other routes
-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delivery_address" TEXT;

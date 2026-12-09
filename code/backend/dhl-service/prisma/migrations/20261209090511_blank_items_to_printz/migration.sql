-- US-039 (#172): the time DHL picked up an order; the expected delivery date is calculated from it
-- AlterTable
ALTER TABLE "orders" ADD COLUMN "pickup_date" DATETIME;

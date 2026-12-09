-- US-040 (#173): store when the receiver confirmed a delivery, e.g. PRINTZ confirming reception of blank items
-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delivered_at" DATETIME;

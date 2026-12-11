-- A product can be fragile (e.g. a ceramic mug); DHL is told when a shipment contains one.
-- Existing products are not fragile until set otherwise.

-- AlterTable
ALTER TABLE "stock" ADD COLUMN "fragile" BOOLEAN NOT NULL DEFAULT false;

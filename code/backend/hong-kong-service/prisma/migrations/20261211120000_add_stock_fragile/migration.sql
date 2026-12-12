-- Add stock.fragile (false for every existing SKU, then true for the ceramic mugs)
-- AlterTable
ALTER TABLE "stock" ADD COLUMN "fragile" BOOLEAN NOT NULL DEFAULT false;
UPDATE "stock" SET "fragile" = true WHERE "sku" LIKE '02-%';

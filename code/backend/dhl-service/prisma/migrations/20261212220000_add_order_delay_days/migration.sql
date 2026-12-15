-- Add orders.delay_days: all the delays since DHL picked the order up, added together
-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delay_days" INTEGER NOT NULL DEFAULT 0;

-- An order that is delayed right now keeps its expected delivery date
UPDATE "orders" SET "delay_days" = (SELECT "delay_days" FROM "statuses" WHERE "statuses"."id" = "orders"."status_id")
WHERE "pickup_date" IS NOT NULL;

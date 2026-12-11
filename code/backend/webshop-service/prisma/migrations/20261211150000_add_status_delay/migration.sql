-- AlterTable: the days a status adds to the expected delivery, sent to the Control Tower as delayDays
ALTER TABLE "order_statuses" ADD COLUMN "delay" INTEGER NOT NULL DEFAULT 0;

-- Backfill (added by hand): the webshop's two statuses before 'processed', for a database that already has the
-- other order statuses and isn't reseeded. An empty database gets every status from the seed, with fixed ids.
INSERT INTO "order_statuses" ("label", "description", "delay")
SELECT 'placed', 'The customer placed the order; the webshop is waiting for the payment', 0
WHERE EXISTS (SELECT 1 FROM "order_statuses" WHERE lower("label") = 'processed')
  AND NOT EXISTS (SELECT 1 FROM "order_statuses" WHERE lower("label") = 'placed');

INSERT INTO "order_statuses" ("label", "description", "delay")
SELECT 'payment delayed', 'The payment hasn''t arrived yet, so the order waits at the webshop', 2
WHERE EXISTS (SELECT 1 FROM "order_statuses" WHERE lower("label") = 'processed')
  AND NOT EXISTS (SELECT 1 FROM "order_statuses" WHERE lower("label") = 'payment delayed');

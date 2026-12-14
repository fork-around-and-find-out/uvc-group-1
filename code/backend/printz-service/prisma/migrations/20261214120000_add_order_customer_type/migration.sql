-- US-014: B2B production orders come before B2C orders, then by the date the customer ordered
ALTER TABLE "printz_order" ADD COLUMN "customer_type" TEXT NOT NULL DEFAULT 'B2C';
ALTER TABLE "printz_order" ADD COLUMN "ordered_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

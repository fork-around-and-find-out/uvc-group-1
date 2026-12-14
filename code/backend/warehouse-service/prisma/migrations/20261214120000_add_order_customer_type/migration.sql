-- US-014: when stock arrives, waiting B2B orders take it before B2C orders
ALTER TABLE "orders" ADD COLUMN "customer_type" TEXT NOT NULL DEFAULT 'B2C';

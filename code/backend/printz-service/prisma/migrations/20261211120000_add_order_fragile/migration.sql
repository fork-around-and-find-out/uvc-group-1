-- Handle-with-care tag, passed on by DHL
ALTER TABLE "printz_order" ADD COLUMN "fragile" BOOLEAN NOT NULL DEFAULT false;

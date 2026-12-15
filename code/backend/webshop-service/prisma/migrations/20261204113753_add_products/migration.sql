-- CreateTable
CREATE TABLE "products" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "image_path" TEXT NOT NULL,
    "customizable" BOOLEAN NOT NULL
);

-- Backfill (added by hand): order parts that already exist need a product for the new foreign key.
-- Each SKU in use gets a placeholder; the seed replaces them with the real catalog.
INSERT INTO "products" ("sku", "title", "summary", "price_cents", "image_path", "customizable")
SELECT DISTINCT "sku", "sku", 'Product details still to be filled in', 0, '', 1 FROM "order_parts";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_order_parts" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "order_parts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "order_parts_sku_fkey" FOREIGN KEY ("sku") REFERENCES "products" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_order_parts" ("id", "order_id", "quantity", "sku") SELECT "id", "order_id", "quantity", "sku" FROM "order_parts";
DROP TABLE "order_parts";
ALTER TABLE "new_order_parts" RENAME TO "order_parts";
CREATE INDEX "order_parts_order_id_idx" ON "order_parts"("order_id");
CREATE INDEX "order_parts_sku_idx" ON "order_parts"("sku");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

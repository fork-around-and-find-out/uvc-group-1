-- Every product gets a re-order threshold, 0 until the CEO sets one
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_stock" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "quantity" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_stock" ("quantity", "sku", "threshold") SELECT "quantity", "sku", coalesce("threshold", 0) AS "threshold" FROM "stock";
DROP TABLE "stock";
ALTER TABLE "new_stock" RENAME TO "stock";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Add stock tasks: a task for staff when a product's stock goes to or below its re-order threshold
-- CreateTable
CREATE TABLE "stock_tasks" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL,
    "purchase_order_id" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "stock_tasks_sku_key" ON "stock_tasks"("sku");
-- CreateTable
CREATE TABLE "order_statuses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status_id" INTEGER NOT NULL,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "quantity" INTEGER NOT NULL,
    "threshold" INTEGER
);

-- CreateIndex
CREATE UNIQUE INDEX "order_statuses_label_key" ON "order_statuses"("label");

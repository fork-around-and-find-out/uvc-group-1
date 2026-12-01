-- CreateTable
CREATE TABLE "languages" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "api_metadata" (
    "messageId" TEXT NOT NULL PRIMARY KEY,
    "original_request_uri" TEXT NOT NULL,
    "api_version_no" REAL NOT NULL,
    "limit" INTEGER NOT NULL,
    "offset" INTEGER NOT NULL,
    "language_id" INTEGER NOT NULL,
    CONSTRAINT "api_metadata_language_id_fkey" FOREIGN KEY ("language_id") REFERENCES "languages" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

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
    "gfu_order_id" INTEGER NOT NULL,
    "status_id" INTEGER NOT NULL,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "quantity" INTEGER NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "languages_label_key" ON "languages"("label");

-- CreateIndex
CREATE UNIQUE INDEX "order_statuses_label_key" ON "order_statuses"("label");

-- CreateIndex
CREATE UNIQUE INDEX "orders_gfu_order_id_key" ON "orders"("gfu_order_id");

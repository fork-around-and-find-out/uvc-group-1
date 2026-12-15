-- CreateTable
CREATE TABLE "customers" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "type" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "orders" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customer_id" INTEGER NOT NULL,
    "payment_method" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "status_id" INTEGER NOT NULL,
    "estimated_delivery_time" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "orders_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "order_statuses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_statuses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "order_parts" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "order_parts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "images" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_part_id" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    CONSTRAINT "images_order_part_id_fkey" FOREIGN KEY ("order_part_id") REFERENCES "order_parts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_part_texts" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "order_part_id" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    CONSTRAINT "order_part_texts_order_part_id_fkey" FOREIGN KEY ("order_part_id") REFERENCES "order_parts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_report" (
    "order_part_id" INTEGER NOT NULL,
    "order_defect_id" INTEGER NOT NULL,
    "additional_info" TEXT,

    PRIMARY KEY ("order_part_id", "order_defect_id"),
    CONSTRAINT "order_report_order_part_id_fkey" FOREIGN KEY ("order_part_id") REFERENCES "order_parts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "order_report_order_defect_id_fkey" FOREIGN KEY ("order_defect_id") REFERENCES "order_defect" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "order_defect" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE INDEX "orders_status_id_idx" ON "orders"("status_id");

-- CreateIndex
CREATE INDEX "order_parts_order_id_idx" ON "order_parts"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "images_order_part_id_key" ON "images"("order_part_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_part_texts_order_part_id_key" ON "order_part_texts"("order_part_id");

-- CreateIndex
CREATE INDEX "order_report_order_defect_id_idx" ON "order_report"("order_defect_id");

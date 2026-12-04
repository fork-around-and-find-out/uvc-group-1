-- CreateTable
CREATE TABLE "printz_status" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delay" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "printz_order" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gfu_order_id" INTEGER NOT NULL,
    "status" INTEGER NOT NULL,
    CONSTRAINT "printz_order_status_fkey" FOREIGN KEY ("status") REFERENCES "printz_status" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

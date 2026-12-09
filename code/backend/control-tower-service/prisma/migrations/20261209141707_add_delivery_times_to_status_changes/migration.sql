-- AlterTable
ALTER TABLE "status_changes" ADD COLUMN "new_delivery_time" DATETIME;
ALTER TABLE "status_changes" ADD COLUMN "previous_delivery_time" DATETIME;

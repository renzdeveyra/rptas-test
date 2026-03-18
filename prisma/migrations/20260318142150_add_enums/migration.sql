/*
  Warnings:

  - Changed the type of `request_type` on the `service_request` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('CERTIFICATION', 'TAX_DECLARATION');

-- AlterTable
ALTER TABLE "service_request" DROP COLUMN "request_type",
ADD COLUMN     "request_type" "RequestType" NOT NULL;

-- CreateIndex
CREATE INDEX "idx_service_request_type" ON "service_request"("request_type");

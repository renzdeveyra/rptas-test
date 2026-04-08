/*
  Warnings:

  - The `status` column on the `tax_declaration` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - A unique constraint covering the columns `[faas_record_id]` on the table `tax_declaration` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "TdRecordStatus" AS ENUM ('ACTIVE', 'SUPERSEDED', 'CANCELLED');

-- DropIndex
DROP INDEX "idx_tax_declaration_created_by";

-- DropIndex
DROP INDEX "idx_td_property";

-- AlterTable
ALTER TABLE "tax_declaration" ADD COLUMN     "actual_use_code" VARCHAR(80),
ADD COLUMN     "assessment_level" DECIMAL(5,4),
ADD COLUMN     "classification" VARCHAR(50),
ADD COLUMN     "declared_area" DECIMAL(12,2),
ADD COLUMN     "faas_record_id" BIGINT,
ADD COLUMN     "market_value" DECIMAL(15,2),
ADD COLUMN     "smv_id" BIGINT,
ADD COLUMN     "sub_classification" VARCHAR(80),
DROP COLUMN "status",
ADD COLUMN     "status" "TdRecordStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateIndex
CREATE UNIQUE INDEX "tax_declaration_faas_record_id_key" ON "tax_declaration"("faas_record_id");

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_faas_record_id_fkey" FOREIGN KEY ("faas_record_id") REFERENCES "faas_record"("id") ON DELETE SET NULL ON UPDATE CASCADE;

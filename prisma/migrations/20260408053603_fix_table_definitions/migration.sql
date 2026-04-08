/*
  Warnings:

  - You are about to drop the column `propertyOwnerId` on the `property` table. All the data in the column will be lost.
  - You are about to drop the column `refSmvRateId` on the `property_improvement` table. All the data in the column will be lost.
  - You are about to drop the column `refSmvRateId` on the `tax_declaration` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "property" DROP CONSTRAINT "property_propertyOwnerId_fkey";

-- DropForeignKey
ALTER TABLE "property_improvement" DROP CONSTRAINT "property_improvement_refSmvRateId_fkey";

-- DropForeignKey
ALTER TABLE "tax_declaration" DROP CONSTRAINT "tax_declaration_refSmvRateId_fkey";

-- AlterTable
ALTER TABLE "property" DROP COLUMN "propertyOwnerId";

-- AlterTable
ALTER TABLE "property_improvement" DROP COLUMN "refSmvRateId";

-- AlterTable
ALTER TABLE "tax_declaration" DROP COLUMN "refSmvRateId";

-- CreateIndex
CREATE INDEX "idx_td_property" ON "tax_declaration"("property_id");

-- CreateIndex
CREATE INDEX "idx_td_smv" ON "tax_declaration"("smv_id");

-- CreateIndex
CREATE INDEX "idx_td_faas" ON "tax_declaration"("faas_record_id");

-- CreateIndex
CREATE INDEX "idx_td_status" ON "tax_declaration"("status");

-- AddForeignKey
ALTER TABLE "property" ADD CONSTRAINT "property_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_improvement" ADD CONSTRAINT "property_improvement_smv_id_fkey" FOREIGN KEY ("smv_id") REFERENCES "ref_smv_rate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_smv_id_fkey" FOREIGN KEY ("smv_id") REFERENCES "ref_smv_rate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

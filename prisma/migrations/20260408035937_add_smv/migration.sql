-- CreateEnum
CREATE TYPE "SmvPropertyKind" AS ENUM ('LAND', 'BUILDING');

-- CreateEnum
CREATE TYPE "BuildingConstructionType" AS ENUM ('TYPE_I', 'TYPE_II', 'TYPE_III', 'TYPE_IV', 'TYPE_V');

-- AlterTable
ALTER TABLE "property_improvement" ADD COLUMN     "refSmvRateId" BIGINT;

-- AlterTable
ALTER TABLE "tax_declaration" ADD COLUMN     "refSmvRateId" BIGINT;

-- CreateTable
CREATE TABLE "ref_smv_rate" (
    "id" BIGSERIAL NOT NULL,
    "ordinance_no" VARCHAR(80) NOT NULL,
    "property_kind" "SmvPropertyKind" NOT NULL,
    "class_code" VARCHAR(20),
    "construction_type" "BuildingConstructionType",
    "base_unit_value" DECIMAL(15,2) NOT NULL,
    "unit_of_measure" VARCHAR(20) NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_smv_rate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_smv_land_class" ON "ref_smv_rate"("property_kind", "class_code");

-- CreateIndex
CREATE INDEX "idx_smv_building_type" ON "ref_smv_rate"("property_kind", "construction_type");

-- CreateIndex
CREATE INDEX "idx_smv_current" ON "ref_smv_rate"("is_current");

-- AddForeignKey
ALTER TABLE "property_improvement" ADD CONSTRAINT "property_improvement_refSmvRateId_fkey" FOREIGN KEY ("refSmvRateId") REFERENCES "ref_smv_rate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_refSmvRateId_fkey" FOREIGN KEY ("refSmvRateId") REFERENCES "ref_smv_rate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

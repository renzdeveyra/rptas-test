/*
  Warnings:

  - A unique constraint covering the columns `[pin]` on the table `property` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "property" ADD COLUMN     "actual_use" VARCHAR(80),
ADD COLUMN     "block_number" VARCHAR(50),
ADD COLUMN     "boundaries" TEXT,
ADD COLUMN     "classification" VARCHAR(50),
ADD COLUMN     "lot_number" VARCHAR(50),
ADD COLUMN     "municipality" VARCHAR(100),
ADD COLUMN     "pin" VARCHAR(30),
ADD COLUMN     "province" VARCHAR(100),
ADD COLUMN     "street_address" TEXT,
ADD COLUMN     "sub_classification" VARCHAR(80),
ADD COLUMN     "survey_number" VARCHAR(50),
ADD COLUMN     "taxability" VARCHAR(20),
ADD COLUMN     "title_number" VARCHAR(100),
ALTER COLUMN "parcel_number" DROP NOT NULL;

-- CreateTable
CREATE TABLE "property_improvement" (
    "id" BIGSERIAL NOT NULL,
    "property_id" BIGINT NOT NULL,
    "improvement_type" VARCHAR(30) NOT NULL,
    "description" VARCHAR(255),
    "structural_type" VARCHAR(50),
    "actual_use" VARCHAR(80),
    "floor_area_sqm" DECIMAL(12,2),
    "number_of_floors" SMALLINT,
    "year_built" SMALLINT,
    "year_acquired" SMALLINT,
    "cost_amount" DECIMAL(15,2),
    "depreciation_rate" DECIMAL(5,4),
    "depreciated_value" DECIMAL(15,2),
    "market_value" DECIMAL(15,2),
    "assessed_value" DECIMAL(15,2),
    "machinery_make" VARCHAR(100),
    "machinery_model" VARCHAR(100),
    "machinery_serial_no" VARCHAR(100),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "property_improvement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_stakeholder" (
    "id" BIGSERIAL NOT NULL,
    "property_id" BIGINT NOT NULL,
    "stakeholder_type" VARCHAR(20) NOT NULL,
    "first_name" VARCHAR(80),
    "last_name" VARCHAR(80),
    "middle_name" VARCHAR(80),
    "company_name" VARCHAR(150),
    "tin" VARCHAR(30),
    "contact_number" VARCHAR(20),
    "email" VARCHAR(100),
    "address" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "property_stakeholder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_improvement_property" ON "property_improvement"("property_id");

-- CreateIndex
CREATE INDEX "idx_stakeholder_property" ON "property_stakeholder"("property_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_pin_key" ON "property"("pin");

-- CreateIndex
CREATE INDEX "idx_property_pin" ON "property"("pin");

-- AddForeignKey
ALTER TABLE "property_improvement" ADD CONSTRAINT "property_improvement_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_stakeholder" ADD CONSTRAINT "property_stakeholder_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'RESCHEDULED');

-- CreateTable
CREATE TABLE "property_inspection" (
    "id" BIGSERIAL NOT NULL,
    "faas_record_id" BIGINT NOT NULL,
    "inspector_id" BIGINT,
    "authority_to_inspect_no" VARCHAR(50),
    "status" "InspectionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduled_date" DATE,
    "scheduled_time_start" TIMETZ,
    "scheduled_time_end" TIMETZ,
    "actual_date" DATE,
    "actual_time_start" TIMETZ,
    "actual_time_end" TIMETZ,
    "cancellation_reason" TEXT,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "property_inspection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "property_inspection_faas_record_id_key" ON "property_inspection"("faas_record_id");

-- CreateIndex
CREATE INDEX "idx_inspection_inspector" ON "property_inspection"("inspector_id");

-- CreateIndex
CREATE INDEX "idx_inspection_date" ON "property_inspection"("scheduled_date");

-- AddForeignKey
ALTER TABLE "property_inspection" ADD CONSTRAINT "property_inspection_faas_record_id_fkey" FOREIGN KEY ("faas_record_id") REFERENCES "faas_record"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_inspection" ADD CONSTRAINT "property_inspection_inspector_id_fkey" FOREIGN KEY ("inspector_id") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

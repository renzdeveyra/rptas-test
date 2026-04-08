-- Step 1: Create the two new workflow enums
CREATE TYPE "CertificationWorkflowStatus" AS ENUM (
  'PENDING_SUBMISSION', 'DOCUMENTS_RECEIVED', 'RECORD_VERIFICATION',
  'ORDER_OF_PAYMENT_ISSUED', 'AWAITING_PAYMENT', 'PAYMENT_RECEIVED',
  'OFFICIAL_RECEIPT_ISSUED', 'OR_SUBMITTED', 'DOCUMENT_PROCESSING',
  'INITIALS_AFFIXED', 'SIGNED', 'DRY_SEAL_STAMPED', 'RELEASED', 'FILED', 'REJECTED'
);

CREATE TYPE "TaxDeclarationWorkflowStatus" AS ENUM (
  'SUBMITTED', 'ROUTING_SLIP_ATTACHED', 'CLAIMING_STUB_ISSUED', 'ENCODED_IN_TRACKING',
  'ASSIGNED_TO_APPRAISER', 'AUTHORITY_TO_INSPECT_READY', 'INSPECTION_SCHEDULED',
  'INSPECTION_IN_PROGRESS', 'FAAS_PREPARED', 'TMCR_UPDATED', 'FAAS_APPROVED',
  'FORWARDED_TO_IT', 'RPTAS_ENCODED', 'TAX_DECLARATION_PRINTED', 'APPRAISER_APPROVED',
  'FINAL_SIGNED', 'READY_FOR_RELEASE', 'RELEASED', 'SCANNED_AND_FILED', 'CANCELLED'
);

-- Step 2: Move columns off the old enums BEFORE dropping them
ALTER TABLE "certification_request"
  DROP COLUMN "status",
  ADD COLUMN "status" "CertificationWorkflowStatus" NOT NULL DEFAULT 'PENDING_SUBMISSION';

ALTER TABLE "tax_declaration_request"
  DROP COLUMN "status",
  ADD COLUMN "status" "TaxDeclarationWorkflowStatus" NOT NULL DEFAULT 'SUBMITTED';

-- Step 3: Now safe to drop the old enums (nothing depends on them anymore)
DROP TYPE "CertificationStatus";
DROP TYPE "TaxDeclarationStatus";

-- Step 4: Rename TdRecordStatus → TaxDeclarationStatus (tax_declaration.status follows automatically)
ALTER TYPE "TdRecordStatus" RENAME TO "TaxDeclarationStatus";

-- Step 5: Add the new columns to property_improvement
ALTER TABLE "property_improvement"
  ADD COLUMN "smv_id" BIGINT,
  ADD COLUMN "td_id" BIGINT;

-- Step 6: Add the FK constraint
ALTER TABLE "property_improvement"
  ADD CONSTRAINT "property_improvement_td_id_fkey"
  FOREIGN KEY ("td_id") REFERENCES "tax_declaration"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Step 7: Indexes
CREATE INDEX "idx_cert_request_status" ON "certification_request"("status");
CREATE INDEX "idx_td_request_status" ON "tax_declaration_request"("status");
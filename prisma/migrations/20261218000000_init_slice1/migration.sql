-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('CITIZEN', 'PERSONNEL');

-- CreateEnum
CREATE TYPE "Division" AS ENUM ('OCA', 'PVSD', 'TMD', 'PAD', 'EDP', 'ARMD', 'ADMIN');

-- CreateEnum
CREATE TYPE "RoleCode" AS ENUM ('CITIZEN_APPLICANT', 'OFFICE_AIDE', 'ADMIN_ASSISTANT', 'ASSESSMENT_CLERK_II', 'ASSESSMENT_CLERK_III', 'LAOO_EVALUATOR', 'TAX_MAPPER', 'DATA_CONTROLLER', 'COMPUTER_OPERATOR', 'SECTION_CHIEF', 'DIVISION_HEAD', 'ASST_CITY_ASSESSOR_OPS', 'CITY_ASSESSOR', 'SYSTEM_ADMIN');

-- CreateEnum
CREATE TYPE "ServiceCode" AS ENUM ('1.1', '2.1');

-- CreateEnum
CREATE TYPE "SubmissionChannel" AS ENUM ('ONLINE_PORTAL', 'ON_PREMISE_KIOSK');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('SUBMITTED', 'HELD_FOR_SPECIAL_ROUTING', 'UNDER_EVALUATION', 'RETURNED_FOR_COMPLIANCE', 'DISCARDED_NON_COMPLIANCE', 'AWAITING_PAYMENT', 'STATION_1_MANUAL_FAAS', 'STATION_2_FAAS_ENCODED', 'STATION_3_FAAS_APPROVED', 'STATION_4_TD_NOA_PRINTED', 'STATION_5_PRE_APPROVED', 'STATION_6_APPROVED', 'STATION_6_APPROVED_AND_POSTED', 'READY_FOR_RELEASE', 'RELEASED', 'FORWARDED_FOR_MAILING', 'RECORD_AND_RPT_VERIFIED', 'ORDER_OF_PAYMENT_ISSUED', 'PAYMENT_VERIFIED', 'DOCUMENT_PRINTED', 'PRE_APPROVED');

-- CreateEnum
CREATE TYPE "FilingCapacity" AS ENUM ('SELF', 'REPRESENTATIVE', 'CORPORATE_REPRESENTATIVE');

-- CreateEnum
CREATE TYPE "FeeCode" AS ENUM ('LATE_FILING_PENALTY', 'SECRETARY_FEE_CTC_TD');

-- CreateEnum
CREATE TYPE "FeeUnit" AS ENUM ('REQUEST', 'COPY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('ORDER_ISSUED', 'OR_VERIFIED');

-- CreateEnum
CREATE TYPE "PropertyKind" AS ENUM ('LAND', 'BUILDING', 'MACHINERY', 'OTHER');

-- CreateEnum
CREATE TYPE "Taxability" AS ENUM ('TAXABLE', 'EXEMPT');

-- CreateEnum
CREATE TYPE "TaxDeclarationStatus" AS ENUM ('DRAFT', 'APPROVED', 'ACTIVE', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "OutputKind" AS ENUM ('CTC_TD', 'FAAS', 'NOA', 'TD');

-- CreateTable
CREATE TABLE "user_account" (
    "id" UUID NOT NULL,
    "identifier" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "user_type" "UserType" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "user_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL,
    "code" "RoleCode" NOT NULL,
    "division" "Division",
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personnel" (
    "id" UUID NOT NULL,
    "user_account_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "division" "Division" NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "personnel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_profile" (
    "id" UUID NOT NULL,
    "user_account_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "citizen_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requestor" (
    "id" UUID NOT NULL,
    "citizen_profile_id" UUID,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "middle_name" TEXT,
    "contact_number" TEXT,
    "email" TEXT,
    "address" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "requestor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_type" (
    "id" UUID NOT NULL,
    "code" "ServiceCode" NOT NULL,
    "lead_division" "Division" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "service_type_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_request" (
    "id" UUID NOT NULL,
    "tracking_number" TEXT NOT NULL,
    "service_type_id" UUID NOT NULL,
    "requestor_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "source_td_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "capacity" "FilingCapacity" NOT NULL,
    "channel" "SubmissionChannel" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'SUBMITTED',
    "special_routing_reason" TEXT,
    "special_routing_cleared_at" TIMESTAMPTZ,
    "special_routing_cleared_by_id" UUID,
    "submitted_at" TIMESTAMPTZ NOT NULL,
    "documents_completed_at" TIMESTAMPTZ,
    "deficiency_remarks" TEXT,
    "compliance_notified_at" TIMESTAMPTZ,
    "compliance_due_at" TIMESTAMPTZ,
    "rpt_payment_verified" BOOLEAN NOT NULL DEFAULT false,
    "rpt_verified_at" TIMESTAMPTZ,
    "rpt_verified_by_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "service_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certification_request" (
    "id" UUID NOT NULL,
    "copy_count" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "certification_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_declaration_request" (
    "id" UUID NOT NULL,
    "tct_number" TEXT,
    "tct_issued_at" DATE,
    "rd_released_at" DATE,
    "rd_release_reference" TEXT,
    "deed_date" DATE,
    "ecar_number" TEXT,
    "scheduled_release_at" TIMESTAMPTZ,
    "mail_due_at" TIMESTAMPTZ,
    "forwarded_for_mailing_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tax_declaration_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_fee" (
    "id" UUID NOT NULL,
    "service_type_id" UUID NOT NULL,
    "code" "FeeCode" NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "per_unit" "FeeUnit" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "service_fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "order_of_payment_no" TEXT NOT NULL,
    "issued_by_id" UUID NOT NULL,
    "issued_at" TIMESTAMPTZ NOT NULL,
    "official_receipt_no" TEXT,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ,
    "amount" DECIMAL(15,2) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'ORDER_ISSUED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_fee_line" (
    "payment_id" UUID NOT NULL,
    "fee_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_amount" DECIMAL(15,2) NOT NULL,
    "line_total" DECIMAL(15,2) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_fee_line_pkey" PRIMARY KEY ("payment_id","fee_id")
);

-- CreateTable
CREATE TABLE "certification_record" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "certification_number" TEXT,
    "printed_at" TIMESTAMPTZ NOT NULL,
    "pre_approved_by_id" UUID,
    "pre_approved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "certification_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_owner" (
    "id" UUID NOT NULL,
    "owner_type" TEXT NOT NULL,
    "first_name" TEXT,
    "middle_name" TEXT,
    "last_name" TEXT,
    "company_name" TEXT,
    "tin" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "property_owner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "pin" TEXT NOT NULL,
    "property_type" "PropertyKind" NOT NULL,
    "street_address" TEXT NOT NULL,
    "barangay" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "boundaries" TEXT NOT NULL,
    "lot_area_sqm" DECIMAL(15,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faas_record" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "faas_sheet_number" TEXT,
    "market_value" DECIMAL(15,2),
    "assessed_value" DECIMAL(15,2),
    "appraiser_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "faas_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_declaration" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "declared_owner_id" UUID NOT NULL,
    "faas_record_id" UUID,
    "previous_td_id" UUID,
    "td_number" TEXT NOT NULL,
    "title_number" TEXT NOT NULL,
    "declared_area" DECIMAL(15,2) NOT NULL,
    "assessment_level" DECIMAL(5,4) NOT NULL,
    "market_value" DECIMAL(15,2) NOT NULL,
    "assessed_value" DECIMAL(15,2) NOT NULL,
    "effectivity_year" INTEGER NOT NULL,
    "effectivity_quarter" INTEGER NOT NULL,
    "taxability" "Taxability" NOT NULL,
    "exemption_reason" TEXT,
    "exemption_proof_reference" TEXT,
    "memoranda" TEXT NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ,
    "status" "TaxDeclarationStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "posted_by_id" UUID,
    "posted_at" TIMESTAMPTZ,

    CONSTRAINT "tax_declaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_upload" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "file_size_bytes" BIGINT,
    "mime_type" TEXT,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_upload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_output" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "document_type" "OutputKind" NOT NULL,
    "storage_path" TEXT NOT NULL,
    "certification_record_id" UUID,
    "tax_declaration_id" UUID,
    "faas_record_id" UUID,
    "released_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_output_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_log" (
    "id" UUID NOT NULL,
    "request_id" UUID,
    "actor_id" UUID NOT NULL,
    "personnel_id" UUID,
    "action_performed" TEXT NOT NULL,
    "from_status" "RequestStatus",
    "to_status" "RequestStatus",
    "remarks" TEXT,
    "form_data_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_code_key" ON "role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "role_id_division_key" ON "role"("id", "division");

-- CreateIndex
CREATE UNIQUE INDEX "personnel_user_account_id_key" ON "personnel"("user_account_id");

-- CreateIndex
CREATE INDEX "personnel_user_account_id_idx" ON "personnel"("user_account_id");

-- CreateIndex
CREATE INDEX "personnel_role_id_division_idx" ON "personnel"("role_id", "division");

-- CreateIndex
CREATE INDEX "personnel_division_role_id_idx" ON "personnel"("division", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_profile_user_account_id_key" ON "citizen_profile"("user_account_id");

-- CreateIndex
CREATE INDEX "citizen_profile_user_account_id_idx" ON "citizen_profile"("user_account_id");

-- CreateIndex
CREATE INDEX "citizen_profile_role_id_idx" ON "citizen_profile"("role_id");

-- CreateIndex
CREATE INDEX "requestor_citizen_profile_id_idx" ON "requestor"("citizen_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_type_code_key" ON "service_type"("code");

-- CreateIndex
CREATE INDEX "service_type_lead_division_idx" ON "service_type"("lead_division");

-- CreateIndex
CREATE UNIQUE INDEX "service_request_tracking_number_key" ON "service_request"("tracking_number");

-- CreateIndex
CREATE INDEX "service_request_service_type_id_status_submitted_at_idx" ON "service_request"("service_type_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "service_request_requestor_id_submitted_at_idx" ON "service_request"("requestor_id", "submitted_at");

-- CreateIndex
CREATE INDEX "service_request_owner_id_idx" ON "service_request"("owner_id");

-- CreateIndex
CREATE INDEX "service_request_property_id_idx" ON "service_request"("property_id");

-- CreateIndex
CREATE INDEX "service_request_source_td_id_property_id_idx" ON "service_request"("source_td_id", "property_id");

-- CreateIndex
CREATE INDEX "service_request_special_routing_cleared_by_id_idx" ON "service_request"("special_routing_cleared_by_id");

-- CreateIndex
CREATE INDEX "service_request_rpt_verified_by_id_idx" ON "service_request"("rpt_verified_by_id");

-- CreateIndex
CREATE INDEX "service_request_status_compliance_due_at_idx" ON "service_request"("status", "compliance_due_at");

-- CreateIndex
CREATE INDEX "certification_request_id_idx" ON "certification_request"("id");

-- CreateIndex
CREATE INDEX "tax_declaration_request_id_idx" ON "tax_declaration_request"("id");

-- CreateIndex
CREATE INDEX "tax_declaration_request_forwarded_for_mailing_at_mail_due_a_idx" ON "tax_declaration_request"("forwarded_for_mailing_at", "mail_due_at");

-- CreateIndex
CREATE INDEX "service_fee_service_type_id_idx" ON "service_fee"("service_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_fee_service_type_id_code_key" ON "service_fee"("service_type_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "payment_order_of_payment_no_key" ON "payment"("order_of_payment_no");

-- CreateIndex
CREATE UNIQUE INDEX "payment_official_receipt_no_key" ON "payment"("official_receipt_no");

-- CreateIndex
CREATE INDEX "payment_request_id_status_idx" ON "payment"("request_id", "status");

-- CreateIndex
CREATE INDEX "payment_issued_by_id_idx" ON "payment"("issued_by_id");

-- CreateIndex
CREATE INDEX "payment_verified_by_id_idx" ON "payment"("verified_by_id");

-- CreateIndex
CREATE INDEX "payment_fee_line_payment_id_idx" ON "payment_fee_line"("payment_id");

-- CreateIndex
CREATE INDEX "payment_fee_line_fee_id_idx" ON "payment_fee_line"("fee_id");

-- CreateIndex
CREATE UNIQUE INDEX "certification_record_request_id_key" ON "certification_record"("request_id");

-- CreateIndex
CREATE INDEX "certification_record_request_id_idx" ON "certification_record"("request_id");

-- CreateIndex
CREATE INDEX "certification_record_pre_approved_by_id_idx" ON "certification_record"("pre_approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_pin_key" ON "property"("pin");

-- CreateIndex
CREATE INDEX "property_owner_id_idx" ON "property"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "faas_record_request_id_key" ON "faas_record"("request_id");

-- CreateIndex
CREATE INDEX "faas_record_request_id_idx" ON "faas_record"("request_id");

-- CreateIndex
CREATE INDEX "faas_record_appraiser_id_idx" ON "faas_record"("appraiser_id");

-- CreateIndex
CREATE INDEX "faas_record_approved_by_id_idx" ON "faas_record"("approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_declaration_faas_record_id_key" ON "tax_declaration"("faas_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_declaration_td_number_key" ON "tax_declaration"("td_number");

-- CreateIndex
CREATE INDEX "tax_declaration_posted_by_id_idx" ON "tax_declaration"("posted_by_id");

-- CreateIndex
CREATE INDEX "tax_declaration_property_id_status_idx" ON "tax_declaration"("property_id", "status");

-- CreateIndex
CREATE INDEX "tax_declaration_declared_owner_id_idx" ON "tax_declaration"("declared_owner_id");

-- CreateIndex
CREATE INDEX "tax_declaration_faas_record_id_idx" ON "tax_declaration"("faas_record_id");

-- CreateIndex
CREATE INDEX "tax_declaration_approved_by_id_idx" ON "tax_declaration"("approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_declaration_id_property_id_key" ON "tax_declaration"("id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_declaration_previous_td_id_property_id_key" ON "tax_declaration"("previous_td_id", "property_id");

-- CreateIndex
CREATE INDEX "document_upload_request_id_document_type_idx" ON "document_upload"("request_id", "document_type");

-- CreateIndex
CREATE INDEX "document_upload_uploaded_by_id_idx" ON "document_upload"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "document_output_request_id_document_type_idx" ON "document_output"("request_id", "document_type");

-- CreateIndex
CREATE INDEX "document_output_certification_record_id_idx" ON "document_output"("certification_record_id");

-- CreateIndex
CREATE INDEX "document_output_tax_declaration_id_idx" ON "document_output"("tax_declaration_id");

-- CreateIndex
CREATE INDEX "document_output_faas_record_id_idx" ON "document_output"("faas_record_id");

-- CreateIndex
CREATE INDEX "transaction_log_request_id_created_at_idx" ON "transaction_log"("request_id", "created_at");

-- CreateIndex
CREATE INDEX "transaction_log_actor_id_created_at_idx" ON "transaction_log"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "transaction_log_personnel_id_idx" ON "transaction_log"("personnel_id");

-- AddForeignKey
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_user_account_id_fkey" FOREIGN KEY ("user_account_id") REFERENCES "user_account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_role_id_division_fkey" FOREIGN KEY ("role_id", "division") REFERENCES "role"("id", "division") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "citizen_profile" ADD CONSTRAINT "citizen_profile_user_account_id_fkey" FOREIGN KEY ("user_account_id") REFERENCES "user_account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "citizen_profile" ADD CONSTRAINT "citizen_profile_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requestor" ADD CONSTRAINT "requestor_citizen_profile_id_fkey" FOREIGN KEY ("citizen_profile_id") REFERENCES "citizen_profile"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_special_routing_cleared_by_id_fkey" FOREIGN KEY ("special_routing_cleared_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_type"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "requestor"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_source_td_id_property_id_fkey" FOREIGN KEY ("source_td_id", "property_id") REFERENCES "tax_declaration"("id", "property_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_request" ADD CONSTRAINT "service_request_rpt_verified_by_id_fkey" FOREIGN KEY ("rpt_verified_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_id_fkey" FOREIGN KEY ("id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_id_fkey" FOREIGN KEY ("id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_fee" ADD CONSTRAINT "service_fee_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_type"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_fee_line" ADD CONSTRAINT "payment_fee_line_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_fee_line" ADD CONSTRAINT "payment_fee_line_fee_id_fkey" FOREIGN KEY ("fee_id") REFERENCES "service_fee"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "certification_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_pre_approved_by_id_fkey" FOREIGN KEY ("pre_approved_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "property" ADD CONSTRAINT "property_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "tax_declaration_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_appraiser_id_fkey" FOREIGN KEY ("appraiser_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_previous_td_id_property_id_fkey" FOREIGN KEY ("previous_td_id", "property_id") REFERENCES "tax_declaration"("id", "property_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_declared_owner_id_fkey" FOREIGN KEY ("declared_owner_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_faas_record_id_fkey" FOREIGN KEY ("faas_record_id") REFERENCES "faas_record"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_upload" ADD CONSTRAINT "document_upload_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_upload" ADD CONSTRAINT "document_upload_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "user_account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_certification_record_id_fkey" FOREIGN KEY ("certification_record_id") REFERENCES "certification_record"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_tax_declaration_id_fkey" FOREIGN KEY ("tax_declaration_id") REFERENCES "tax_declaration"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_faas_record_id_fkey" FOREIGN KEY ("faas_record_id") REFERENCES "faas_record"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user_account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_personnel_id_fkey" FOREIGN KEY ("personnel_id") REFERENCES "personnel"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- QC Slice 1 invariants not expressed by the Prisma datamodel.
CREATE UNIQUE INDEX uq_live_identifier ON user_account (identifier) WHERE deleted_at IS NULL;

ALTER TABLE role ADD CONSTRAINT role_matrix_division CHECK (
    (code = 'CITIZEN_APPLICANT' AND division IS NULL) OR
    (division IS NOT NULL AND (
        (division = 'ADMIN' AND code IN ('OFFICE_AIDE', 'ADMIN_ASSISTANT')) OR
        (division = 'ARMD' AND code IN ('ASSESSMENT_CLERK_II', 'ASSESSMENT_CLERK_III')) OR
        (division = 'PVSD' AND code IN ('LAOO_EVALUATOR', 'SECTION_CHIEF')) OR
        (division = 'TMD' AND code = 'TAX_MAPPER') OR
        (division = 'EDP' AND code IN ('DATA_CONTROLLER', 'COMPUTER_OPERATOR', 'SYSTEM_ADMIN')) OR
        (division = 'PAD' AND code = 'DIVISION_HEAD') OR
        (division = 'OCA' AND code IN ('ASST_CITY_ASSESSOR_OPS', 'CITY_ASSESSOR'))
    ))
);
ALTER TABLE service_type ADD CONSTRAINT service_lead CHECK (
    (code = '1.1' AND lead_division = 'PVSD') OR (code = '2.1' AND lead_division = 'ARMD')
);
ALTER TABLE service_request
    ADD CONSTRAINT rpt_verification CHECK (
        rpt_payment_verified = (rpt_verified_at IS NOT NULL) AND
        rpt_payment_verified = (rpt_verified_by_id IS NOT NULL)
    ),
    ADD CONSTRAINT special_routing_clearance CHECK (
        (special_routing_cleared_at IS NULL) = (special_routing_cleared_by_id IS NULL) AND
        (status = 'HELD_FOR_SPECIAL_ROUTING') =
            (special_routing_reason IS NOT NULL AND special_routing_cleared_at IS NULL) AND
        (special_routing_cleared_at IS NULL OR special_routing_reason IS NOT NULL)
    );
ALTER TABLE tax_declaration_request ADD CONSTRAINT rd_release_evidence CHECK (
    (rd_released_at IS NULL) = (rd_release_reference IS NULL) AND btrim(rd_release_reference) <> ''
);
ALTER TABLE certification_request ADD CONSTRAINT positive_copy_count CHECK (copy_count > 0);
ALTER TABLE service_fee ADD CONSTRAINT positive_service_fee CHECK (amount > 0);
ALTER TABLE payment
    ADD CONSTRAINT positive_order_amount CHECK (amount > 0),
    ADD CONSTRAINT normalized_op CHECK (order_of_payment_no <> '' AND order_of_payment_no = upper(btrim(order_of_payment_no))),
    ADD CONSTRAINT normalized_or CHECK (official_receipt_no <> '' AND official_receipt_no = upper(btrim(official_receipt_no))),
    ADD CONSTRAINT or_verification CHECK (
        (status = 'OR_VERIFIED' AND num_nonnulls(official_receipt_no, verified_by_id, verified_at) = 3) OR
        (status = 'ORDER_ISSUED' AND num_nonnulls(official_receipt_no, verified_by_id, verified_at) = 0)
    );
ALTER TABLE payment_fee_line ADD CONSTRAINT payment_fee_line_total CHECK (
    quantity > 0 AND unit_amount > 0 AND line_total = quantity * unit_amount
);
ALTER TABLE certification_record ADD CONSTRAINT certification_approval CHECK (
    (pre_approved_at IS NULL) = (pre_approved_by_id IS NULL)
);
ALTER TABLE faas_record ADD CONSTRAINT faas_approval CHECK (
    (approved_at IS NULL) = (approved_by_id IS NULL)
);
ALTER TABLE tax_declaration
    ADD CONSTRAINT normalized_td CHECK (td_number <> '' AND td_number = upper(btrim(td_number))),
    ADD CONSTRAINT td_quarter CHECK (effectivity_quarter BETWEEN 1 AND 4),
    ADD CONSTRAINT td_exemption CHECK (taxability <> 'EXEMPT' OR (
        nullif(btrim(exemption_reason), '') IS NOT NULL AND nullif(btrim(exemption_proof_reference), '') IS NOT NULL
    )),
    ADD CONSTRAINT td_approval CHECK (
        (status = 'DRAFT') = (approved_at IS NULL) AND (approved_at IS NULL) = (approved_by_id IS NULL)
    ),
    ADD CONSTRAINT td_posting CHECK (
        (posted_at IS NULL) = (posted_by_id IS NULL) AND previous_td_id IS DISTINCT FROM id AND
        ((status IN ('DRAFT', 'APPROVED') AND posted_at IS NULL AND previous_td_id IS NULL) OR
         (status IN ('ACTIVE', 'SUPERSEDED') AND
            (faas_record_id IS NULL OR (posted_at IS NOT NULL AND previous_td_id IS NOT NULL))))
    );
ALTER TABLE document_output ADD CONSTRAINT output_parent CHECK (
    num_nonnulls(certification_record_id, faas_record_id, tax_declaration_id) = 1 AND (
        (document_type = 'CTC_TD' AND certification_record_id IS NOT NULL) OR
        (document_type = 'FAAS' AND faas_record_id IS NOT NULL) OR
        (document_type IN ('TD', 'NOA') AND tax_declaration_id IS NOT NULL)
    )
);

CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% prohibited on %', TG_OP, TG_TABLE_NAME USING ERRCODE = '55000';
END;
$$;

-- Statement triggers cover TRUNCATE as well as row mutations.
CREATE TRIGGER transaction_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON transaction_log
    FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER document_upload_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON document_upload
    FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER payment_fee_line_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON payment_fee_line
    FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation();

CREATE TRIGGER retain_submission_time BEFORE UPDATE ON service_request
    FOR EACH ROW WHEN (OLD.submitted_at IS DISTINCT FROM NEW.submitted_at) EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER retain_issued_amount BEFORE UPDATE ON payment
    FOR EACH ROW WHEN (OLD.amount IS DISTINCT FROM NEW.amount) EXECUTE FUNCTION reject_mutation();

-- Only supersession may change an already posted declaration.
CREATE TRIGGER retain_posted_td BEFORE UPDATE ON tax_declaration
    FOR EACH ROW WHEN (OLD.status IN ('ACTIVE', 'SUPERSEDED') AND NOT (
        OLD.status = 'ACTIVE' AND NEW.status = 'SUPERSEDED' AND
        to_jsonb(OLD) - 'status' - 'updated_at' = to_jsonb(NEW) - 'status' - 'updated_at'
    )) EXECUTE FUNCTION reject_mutation();

DO $$
DECLARE
    protected_table text;
BEGIN
    FOREACH protected_table IN ARRAY ARRAY[
        'user_account', 'service_request', 'certification_request', 'tax_declaration_request',
        'payment', 'certification_record', 'faas_record', 'tax_declaration', 'document_output'
    ] LOOP
        EXECUTE format('CREATE TRIGGER retain_record BEFORE DELETE OR TRUNCATE ON %I
                        FOR EACH STATEMENT EXECUTE FUNCTION reject_mutation()', protected_table);
    END LOOP;
END;
$$;

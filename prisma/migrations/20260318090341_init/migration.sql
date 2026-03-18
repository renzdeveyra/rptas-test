-- CreateEnum
CREATE TYPE "CertificationStatus" AS ENUM ('PENDING_SUBMISSION', 'DOCUMENTS_RECEIVED', 'RECORD_VERIFICATION', 'ORDER_OF_PAYMENT_ISSUED', 'AWAITING_PAYMENT', 'PAYMENT_RECEIVED', 'OFFICIAL_RECEIPT_ISSUED', 'OR_SUBMITTED', 'DOCUMENT_PROCESSING', 'INITIALS_AFFIXED', 'SIGNED', 'DRY_SEAL_STAMPED', 'RELEASED', 'FILED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TaxDeclarationStatus" AS ENUM ('SUBMITTED', 'ROUTING_SLIP_ATTACHED', 'CLAIMING_STUB_ISSUED', 'ENCODED_IN_TRACKING', 'ASSIGNED_TO_APPRAISER', 'AUTHORITY_TO_INSPECT_READY', 'INSPECTION_SCHEDULED', 'INSPECTION_IN_PROGRESS', 'FAAS_PREPARED', 'TMCR_UPDATED', 'FAAS_APPROVED', 'FORWARDED_TO_IT', 'RPTAS_ENCODED', 'TAX_DECLARATION_PRINTED', 'APPRAISER_APPROVED', 'FINAL_SIGNED', 'READY_FOR_RELEASE', 'RELEASED', 'SCANNED_AND_FILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('ORDER_ISSUED', 'PAID', 'REFUNDED', 'VOIDED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('SMS', 'EMAIL');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('PERSONNEL', 'CITIZEN');

-- CreateTable
CREATE TABLE "service_request" (
    "id" UUID NOT NULL,
    "tracking_number" VARCHAR(80) NOT NULL,
    "request_type" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" BIGSERIAL NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "permissions_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personnel" (
    "id" BIGSERIAL NOT NULL,
    "user_account_id" UUID,
    "role_id" BIGINT NOT NULL,
    "first_name" VARCHAR(80) NOT NULL,
    "last_name" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "personnel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_profile" (
    "id" BIGSERIAL NOT NULL,
    "user_account_id" UUID NOT NULL,
    "owner_id" BIGINT,
    "requestor_id" BIGINT,

    CONSTRAINT "citizen_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_account" (
    "id" UUID NOT NULL,
    "identifier" VARCHAR(150) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "user_type" "UserType" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "user_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_owner" (
    "id" BIGSERIAL NOT NULL,
    "owner_type" VARCHAR(20) NOT NULL,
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

    CONSTRAINT "property_owner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requestor" (
    "id" BIGSERIAL NOT NULL,
    "first_name" VARCHAR(80) NOT NULL,
    "last_name" VARCHAR(80) NOT NULL,
    "middle_name" VARCHAR(80),
    "company_name" VARCHAR(150),
    "contact_number" VARCHAR(20),
    "email" VARCHAR(100),
    "address" TEXT,
    "is_representative" BOOLEAN NOT NULL DEFAULT false,
    "represented_owner_id" BIGINT,
    "auth_document_type" VARCHAR(60),
    "auth_document_reference" VARCHAR(100),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "requestor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property" (
    "id" BIGSERIAL NOT NULL,
    "owner_id" BIGINT NOT NULL,
    "barangay" VARCHAR(100),
    "parcel_number" VARCHAR(50) NOT NULL,
    "property_type" VARCHAR(50) NOT NULL,
    "lot_area_sqm" DECIMAL(12,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_property" (
    "request_id" UUID NOT NULL,
    "property_id" BIGINT NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'Subject',

    CONSTRAINT "request_property_pkey" PRIMARY KEY ("request_id","property_id")
);

-- CreateTable
CREATE TABLE "service_type" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "requires_field_inspection" BOOLEAN NOT NULL DEFAULT false,
    "base_processing_time_minutes" INTEGER,
    "requirements_json" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "service_type_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_fee" (
    "id" BIGSERIAL NOT NULL,
    "service_type_id" BIGINT NOT NULL,
    "fee_label" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "applies_to" VARCHAR(50) NOT NULL DEFAULT 'All',
    "per_unit" VARCHAR(50) NOT NULL DEFAULT 'Request',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certification_request" (
    "id" UUID NOT NULL,
    "service_type_id" BIGINT NOT NULL,
    "certification_type" VARCHAR(150) NOT NULL,
    "status" "CertificationStatus" NOT NULL DEFAULT 'PENDING_SUBMISSION',
    "client_id" BIGINT NOT NULL,
    "requestor_id" BIGINT,
    "assigned_staff_id" BIGINT,
    "tct_number" VARCHAR(100),
    "issued_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "certification_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_declaration_request" (
    "id" UUID NOT NULL,
    "service_type_id" BIGINT NOT NULL,
    "transaction_type" VARCHAR(100) NOT NULL,
    "status" "TaxDeclarationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "claiming_stub_number" VARCHAR(50),
    "routing_slip_number" VARCHAR(80),
    "client_id" BIGINT NOT NULL,
    "requestor_id" BIGINT,
    "assigned_appraiser_id" BIGINT,
    "tct_number" VARCHAR(100),
    "property_address" TEXT,
    "tax_declaration_number" VARCHAR(50),
    "new_tax_declaration_number" VARCHAR(50),
    "authority_to_inspect_no" VARCHAR(50),
    "ecar_number" VARCHAR(100),
    "city_assessor_approved_at" TIMESTAMPTZ,
    "final_signature_at" TIMESTAMPTZ,
    "released_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tax_declaration_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "order_of_payment_no" VARCHAR(50),
    "official_receipt_no" VARCHAR(50),
    "amount" DECIMAL(12,2),
    "payment_method" VARCHAR(50),
    "collector_id" BIGINT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'ORDER_ISSUED',
    "paid_at" TIMESTAMPTZ,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_fee_line" (
    "payment_id" BIGINT NOT NULL,
    "fee_id" BIGINT NOT NULL,
    "quantity" SMALLINT NOT NULL DEFAULT 1,
    "unit_amount" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "payment_fee_line_pkey" PRIMARY KEY ("payment_id","fee_id")
);

-- CreateTable
CREATE TABLE "certification_record" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "certification_type" VARCHAR(150) NOT NULL,
    "certification_number" VARCHAR(80),
    "copy_count" SMALLINT NOT NULL DEFAULT 1,
    "dry_seal_affixed" BOOLEAN NOT NULL DEFAULT false,
    "dry_seal_affixed_at" TIMESTAMPTZ,
    "initialed_by" BIGINT,
    "initialed_at" TIMESTAMPTZ,
    "signed_by" BIGINT,
    "signed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,

    CONSTRAINT "certification_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faas_record" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID,
    "inspection_date" DATE,
    "faas_sheet_number" VARCHAR(50),
    "market_value" DECIMAL(15,2),
    "assessed_value" DECIMAL(15,2),
    "faas_sheet_file_path" VARCHAR(500),
    "appraiser_id" BIGINT,
    "approved_by" BIGINT,
    "approved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,

    CONSTRAINT "faas_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_declaration" (
    "id" BIGSERIAL NOT NULL,
    "property_id" BIGINT NOT NULL,
    "td_number" VARCHAR(50) NOT NULL,
    "assessed_value" DECIMAL(15,2),
    "status" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,

    CONSTRAINT "tax_declaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "td_lineage" (
    "parent_td_id" BIGINT NOT NULL,
    "child_td_id" BIGINT NOT NULL,
    "lineage_type" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,

    CONSTRAINT "td_lineage_pkey" PRIMARY KEY ("parent_td_id","child_td_id")
);

-- CreateTable
CREATE TABLE "tax_map" (
    "id" BIGSERIAL NOT NULL,
    "property_id" BIGINT NOT NULL,
    "map_sheet_number" VARCHAR(50) NOT NULL,
    "revision_date" DATE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tax_map_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_upload" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "document_type" VARCHAR(100) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "storage_path" VARCHAR(500) NOT NULL,
    "file_size_bytes" BIGINT,
    "mime_type" VARCHAR(100),
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "document_upload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_output" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "document_type" VARCHAR(100) NOT NULL,
    "document_subtype" VARCHAR(50),
    "storage_path" VARCHAR(500),
    "certification_record_id" BIGINT,
    "tax_declaration_id" BIGINT,
    "tax_map_id" BIGINT,
    "released_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "document_output_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_log" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action_performed" VARCHAR(100) NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "remarks" TEXT,
    "form_data_snapshot" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "personnelId" BIGINT,

    CONSTRAINT "transaction_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" BIGSERIAL NOT NULL,
    "request_id" UUID NOT NULL,
    "sent_by" BIGINT,
    "channel" "NotificationChannel" NOT NULL,
    "recipient" VARCHAR(150) NOT NULL,
    "subject" VARCHAR(255),
    "body" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "sent_at" TIMESTAMPTZ,
    "error_detail" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_request_tracking_number_key" ON "service_request"("tracking_number");

-- CreateIndex
CREATE INDEX "idx_service_request_type" ON "service_request"("request_type");

-- CreateIndex
CREATE UNIQUE INDEX "personnel_user_account_id_key" ON "personnel"("user_account_id");

-- CreateIndex
CREATE INDEX "idx_personnel_role" ON "personnel"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_profile_user_account_id_key" ON "citizen_profile"("user_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_profile_owner_id_key" ON "citizen_profile"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_profile_requestor_id_key" ON "citizen_profile"("requestor_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_account_identifier_key" ON "user_account"("identifier");

-- CreateIndex
CREATE INDEX "idx_requestor_owner" ON "requestor"("represented_owner_id");

-- CreateIndex
CREATE INDEX "idx_property_owner" ON "property"("owner_id");

-- CreateIndex
CREATE INDEX "idx_req_property_prop" ON "request_property"("property_id");

-- CreateIndex
CREATE INDEX "idx_req_property_request" ON "request_property"("request_id");

-- CreateIndex
CREATE INDEX "idx_fee_service" ON "service_fee"("service_type_id");

-- CreateIndex
CREATE INDEX "idx_cert_request_client" ON "certification_request"("client_id");

-- CreateIndex
CREATE INDEX "idx_cert_request_service_type" ON "certification_request"("service_type_id");

-- CreateIndex
CREATE INDEX "idx_cert_request_requestor" ON "certification_request"("requestor_id");

-- CreateIndex
CREATE INDEX "idx_cert_request_status" ON "certification_request"("status");

-- CreateIndex
CREATE INDEX "idx_td_request_client" ON "tax_declaration_request"("client_id");

-- CreateIndex
CREATE INDEX "idx_td_request_service_type" ON "tax_declaration_request"("service_type_id");

-- CreateIndex
CREATE INDEX "idx_td_request_requestor" ON "tax_declaration_request"("requestor_id");

-- CreateIndex
CREATE INDEX "idx_td_request_status" ON "tax_declaration_request"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_request_id_key" ON "payment"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_official_receipt_no_key" ON "payment"("official_receipt_no");

-- CreateIndex
CREATE INDEX "idx_payment_collector" ON "payment"("collector_id");

-- CreateIndex
CREATE INDEX "idx_pay_fee_line_fee" ON "payment_fee_line"("fee_id");

-- CreateIndex
CREATE UNIQUE INDEX "certification_record_request_id_key" ON "certification_record"("request_id");

-- CreateIndex
CREATE INDEX "idx_cert_record_signer" ON "certification_record"("signed_by");

-- CreateIndex
CREATE INDEX "idx_certification_record_created_by" ON "certification_record"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "faas_record_request_id_key" ON "faas_record"("request_id");

-- CreateIndex
CREATE INDEX "idx_faas_record_created_by" ON "faas_record"("created_by");

-- CreateIndex
CREATE INDEX "idx_td_property" ON "tax_declaration"("property_id");

-- CreateIndex
CREATE INDEX "idx_tax_declaration_created_by" ON "tax_declaration"("created_by");

-- CreateIndex
CREATE INDEX "idx_td_lineage_parent" ON "td_lineage"("parent_td_id");

-- CreateIndex
CREATE INDEX "idx_td_lineage_child" ON "td_lineage"("child_td_id");

-- CreateIndex
CREATE INDEX "idx_td_lineage_created_by" ON "td_lineage"("created_by");

-- CreateIndex
CREATE INDEX "idx_tax_map_property" ON "tax_map"("property_id");

-- CreateIndex
CREATE INDEX "idx_doc_upload_request" ON "document_upload"("request_id");

-- CreateIndex
CREATE INDEX "idx_output_request" ON "document_output"("request_id");

-- CreateIndex
CREATE INDEX "idx_output_cert_record" ON "document_output"("certification_record_id");

-- CreateIndex
CREATE INDEX "idx_output_td" ON "document_output"("tax_declaration_id");

-- CreateIndex
CREATE INDEX "idx_output_map" ON "document_output"("tax_map_id");

-- CreateIndex
CREATE INDEX "idx_log_request" ON "transaction_log"("request_id");

-- CreateIndex
CREATE INDEX "idx_log_actor" ON "transaction_log"("actor_id");

-- CreateIndex
CREATE INDEX "idx_notification_request" ON "notification"("request_id");

-- AddForeignKey
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_user_account_id_fkey" FOREIGN KEY ("user_account_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_profile" ADD CONSTRAINT "citizen_profile_user_account_id_fkey" FOREIGN KEY ("user_account_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_profile" ADD CONSTRAINT "citizen_profile_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "property_owner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_profile" ADD CONSTRAINT "citizen_profile_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "requestor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requestor" ADD CONSTRAINT "requestor_represented_owner_id_fkey" FOREIGN KEY ("represented_owner_id") REFERENCES "property_owner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property" ADD CONSTRAINT "property_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_property" ADD CONSTRAINT "request_property_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_property" ADD CONSTRAINT "request_property_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_fee" ADD CONSTRAINT "service_fee_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_type"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_id_fkey" FOREIGN KEY ("id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_type"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "requestor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_request" ADD CONSTRAINT "certification_request_assigned_staff_id_fkey" FOREIGN KEY ("assigned_staff_id") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_id_fkey" FOREIGN KEY ("id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_type"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "requestor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration_request" ADD CONSTRAINT "tax_declaration_request_assigned_appraiser_id_fkey" FOREIGN KEY ("assigned_appraiser_id") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "certification_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_collector_id_fkey" FOREIGN KEY ("collector_id") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_fee_line" ADD CONSTRAINT "payment_fee_line_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_fee_line" ADD CONSTRAINT "payment_fee_line_fee_id_fkey" FOREIGN KEY ("fee_id") REFERENCES "service_fee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "certification_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_initialed_by_fkey" FOREIGN KEY ("initialed_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_signed_by_fkey" FOREIGN KEY ("signed_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification_record" ADD CONSTRAINT "certification_record_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "tax_declaration_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_appraiser_id_fkey" FOREIGN KEY ("appraiser_id") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faas_record" ADD CONSTRAINT "faas_record_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_declaration" ADD CONSTRAINT "tax_declaration_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "td_lineage" ADD CONSTRAINT "td_lineage_parent_td_id_fkey" FOREIGN KEY ("parent_td_id") REFERENCES "tax_declaration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "td_lineage" ADD CONSTRAINT "td_lineage_child_td_id_fkey" FOREIGN KEY ("child_td_id") REFERENCES "tax_declaration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "td_lineage" ADD CONSTRAINT "td_lineage_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "td_lineage" ADD CONSTRAINT "td_lineage_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_map" ADD CONSTRAINT "tax_map_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_upload" ADD CONSTRAINT "document_upload_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_certification_record_id_fkey" FOREIGN KEY ("certification_record_id") REFERENCES "certification_record"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_tax_declaration_id_fkey" FOREIGN KEY ("tax_declaration_id") REFERENCES "tax_declaration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_output" ADD CONSTRAINT "document_output_tax_map_id_fkey" FOREIGN KEY ("tax_map_id") REFERENCES "tax_map"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_log" ADD CONSTRAINT "transaction_log_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

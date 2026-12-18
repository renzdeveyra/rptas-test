# QC Office of the City Assessor — Step 0 schema audit

**Gate A approved.** ADR-001 through ADR-005 accepted. The 20-model [Slice 1 schema](prisma/schema.prisma) covers QC services 1.1 and 2.1. [SCHEMA_BACKLOG.prisma](SCHEMA_BACKLOG.prisma) is not a second schema to generate.

## Human decisions (1–10)

1. Grant `LAOO_EVALUATOR` `payment:verify_or` for 1.1 late-filing ORs only. Keep 2.1 verification with ARMD.
2. Station 6: `CITY_ASSESSOR` performs `td:final_approve`; only `COMPUTER_OPERATOR` performs `td:post_approved` afterward.
3. Compare initial `submittedAt` with the 60-calendar-day deadline from `tctIssuedAt`, or `rdReleasedAt` when evidenced by Acknowledgement Slip / EPEB No. Extend weekend/holiday deadlines to the next working day. Returns and `documentsCompletedAt` never reset eligibility.
4. Log each deficiency notification and its 15-working-day deadline separately in `TransactionLog`. Mail unclaimed TDs five calendar days from scheduled release, rolling weekends/holidays to the next working day.
5. Store normalized, nonblank TD, OP and OR numbers (trimmed uppercase), each unique across QC, including historical rows.
6. Each standard filing has one subject property and one matching source TD. `RequestProperty` remains parked.
7. Verified legacy TDs may have `faasRecordId = null`. At posting, atomically mark the prior TD `SUPERSEDED`, link the replacement via `previousTdId`, activate it and update `Property.ownerId`.
8. Only the verified filing `UserAccount` has citizen read access unless explicit case authorization is recorded. Never auto-link kiosk or representative filings.
9. Retain legal, financial and audit records without destructive deletion. Only accounts support soft deletion; `user_account.identifier` is unique only `WHERE deleted_at IS NULL`.
10. Before Service 5.0, hold area ≥5,000 sqm, disputes/court orders, overlapping claims or bulk requests in `HELD_FOR_SPECIAL_ROUTING` until explicit `ADMIN_ASSISTANT` or `CITY_ASSESSOR` clearance. Log reason and clearance before ordinary evaluation.

## Original draft audit

Basis: `docs/DOMAIN_RULES_QC.md` §§1–6, `docs/qc-services.json` global rules and services 1.1/2.1, `docs/qc-rbac-matrix.json`, and the original `prisma/schema.prisma`. Model rows classify the entity; field groups classify every draft field, including relation ends. Domain Entity includes reference rows and events. No entire table is a screen. Parked fields of retained entities stay out of the baseline.

| Model / Field | Classification (Domain Entity / Admin-UI Artifact / Missing Invariant / Parked) | Issue | Required Action |
|---|---|---|---|
| **ServiceRequest** | Domain Entity | Common case lacks intake and gates | Add service, filer, owner, subject, capacity, channel, submission/completion, compliance and RPT evidence, payments and updatedAt. |
| `ServiceRequest` · `requestType` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `ServiceRequest` · `requestProperties`, `notifications` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `ServiceRequest` · `id`, `trackingNumber`, `createdAt`, `certificationRequest`, `taxDeclarationRequest`, `documentUploads`, `documentOutputs`, `transactionLogs` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Role** | Domain Entity | Unkeyed permission container | Unique matrix code and division; never grant by title. |
| `Role` · `title` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `Role` · `permissionsJson` | Missing Invariant | Uncontrolled grants | Use only matrix permissions and stations by code. |
| `Role` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `Role` · `id` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `Role` · `createdAt`, `updatedAt`, `personnel` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Personnel** | Domain Entity | Missing division scope | Require account and composite FK to role and division. Attribute staff actions. |
| `Personnel` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `Personnel` · `certRecordsCreated`, `certRecordsUpdated`, `faasRecordsCreated`, `faasRecordsUpdated`, `taxDeclarationsCreated`, `taxDeclarationsUpdated` | Missing Invariant | Optional attribution misses intervening actions | Require transactional actor log instead. |
| `Personnel` · `certRecordsInitialed`, `certRecordsSigned`, `faasRecordsAppraised`, `faasRecordsApproved`, `paymentsCollected` | Missing Invariant | Outdated actor semantics | Use certifications, preparedSheets, approvedSheets, orders and verifications. |
| `Personnel` · `certRequestsAssigned`, `tdRequestsAssigned`, `tdLineageCreated`, `tdLineageUpdated`, `notifications`, `propertyInspections` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `Personnel` · `id`, `userAccountId`, `roleId`, `role`, `user` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `Personnel` · `firstName`, `lastName`, `createdAt`, `updatedAt`, `transactionLogs` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **CitizenProfile** | Domain Entity | Unique owner and contact links confuse authority | Add role and timestamps; reverse to many filing contacts, remove owner pointer. |
| `CitizenProfile` · `ownerId`, `owner`, `requestorId`, `requestor` | Missing Invariant | Unique personal links cannot authorize filings | Use Requestor.citizenProfileId; no permanent owner grant. |
| `CitizenProfile` · `id`, `userAccountId`, `user` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| **UserAccount** | Domain Entity | Local JWT principal | Require matching account type/profile and live account; retain historic subject. |
| `UserAccount` · `identifier`, `deletedAt` | Missing Invariant | Global uniqueness blocks reuse | Enforce live-only uniqueness; preserve subject UUID. |
| `UserAccount` · `id`, `passwordHash`, `userType`, `isActive`, `createdAt`, `updatedAt`, `personnel`, `citizenProfile`, `transactionLogs` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **PropertyOwner** | Domain Entity | Legal principal is not a login | Separate current property, declared owner and request owner; require name or company and TIN. |
| `PropertyOwner` · `citizenProfile`, `requestors` | Missing Invariant | Implied account authority | Use owner and requestor on request. |
| `PropertyOwner` · `contactNumber`, `email`, `address` | Parked | No independent owner contact workflow | Keep only filing contact details. |
| `PropertyOwner` · `tin` | Missing Invariant | Optional RPIS identifier | Require and audit access. |
| `PropertyOwner` · `certificationRequests`, `taxDeclarationRequests` | Missing Invariant | Duplicate subtype links | Replace with common requests inverse. |
| `PropertyOwner` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `PropertyOwner` · `id` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `PropertyOwner` · `ownerType`, `firstName`, `lastName`, `middleName`, `companyName`, `createdAt`, `updatedAt`, `properties` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Requestor** | Domain Entity | Representative cannot be tied to one owner | Optional nonunique citizenProfileId. Reuse contact across filings without inheriting authority. |
| `Requestor` · `companyName` | Parked | Company is a principal | Use owner company and corporate evidence. |
| `Requestor` · `isRepresentative`, `representedOwnerId`, `authDocumentType`, `authDocumentReference`, `representedOwner` | Missing Invariant | Authority leaks across filings | Use request capacity, owner and authority uploads per request. |
| `Requestor` · `certificationRequests`, `taxDeclarationRequests` | Missing Invariant | Duplicate subtype links | Replace with common requests inverse. |
| `Requestor` · `id` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `Requestor` · `firstName`, `lastName`, `middleName`, `contactNumber`, `email`, `address`, `createdAt`, `updatedAt`, `citizenProfile` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Property** | Domain Entity | Mutable current owner is not TD history | Keep current owner, require kind, unique PIN, boundaries and QC street/barangay/district/city. |
| `Property` · `taxability`, `titleNumber` | Missing Invariant | Mutable property cannot preserve legal history | Move to TD. |
| `Property` · `pin`, `propertyType`, `streetAddress`, `barangay`, `municipality`, `province`, `boundaries` | Missing Invariant | Loose location and kind | Require typed kind and QC fields above; replace municipality/province with city/district. |
| `Property` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `Property` · `parcelNumber`, `surveyNumber`, `lotNumber`, `blockNumber`, `taxMaps`, `requestProperties`, `improvements`, `stakeholders` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `Property` · `id`, `ownerId`, `owner` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `Property` · `lotAreaSqm`, `createdAt`, `updatedAt`, `taxDeclarations` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **PropertyImprovement** | Parked | Appraisal and depreciation outside transfer | Defer detailed improvements. |
| `PropertyImprovement` · `id`, `propertyId`, `tdId`, `smvId`, `improvementType`, `description`, `structuralType`, `actualUse`, `floorAreaSqm`, `numberOfFloors`, `yearBuilt`, `yearAcquired`, `costAmount`, `depreciationRate`, `depreciatedValue`, `marketValue`, `assessedValue`, `machineryMake`, `machineryModel`, `machinerySerialNo`, `createdAt`, `updatedAt`, `deletedAt`, `property`, `taxDecl`, `smvRate` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **RequestProperty** | Parked | No bulk flow in Slice 1 | Use single subject FK; re-evaluate join for multi-property scope. |
| `RequestProperty` · `requestId`, `propertyId`, `role`, `request`, `property` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **PropertyStakeholder** | Parked | Additional RPIS parties | Defer co-ownership and administrator/beneficiary TINs; redesign against TD history. |
| `PropertyStakeholder` · `id`, `propertyId`, `stakeholderType`, `firstName`, `lastName`, `middleName`, `companyName`, `tin`, `contactNumber`, `email`, `address`, `createdAt`, `updatedAt`, `deletedAt`, `property` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **ServiceType** | Domain Entity | Missing QC key | Unique codes 1.1 PVSD and 2.1 ARMD; map leadDivision and parent requests. |
| `ServiceType` · `name`, `category`, `baseProcessingTimeMinutes`, `requirementsJson` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `ServiceType` · `certificationRequests`, `taxDeclarationRequests` | Missing Invariant | Duplicate subtype links | Replace with common requests inverse. |
| `ServiceType` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `ServiceType` · `requiresFieldInspection` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `ServiceType` · `id` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `ServiceType` · `createdAt`, `updatedAt`, `serviceFees` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **ServiceFee** | Domain Entity | Uncontrolled unit and no update time | Code + service uniqueness, typed unit and updatedAt. Restrict service FK. |
| `ServiceFee` · `feeLabel`, `appliesTo` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `ServiceFee` · `perUnit` | Missing Invariant | Free string | COPY or REQUEST per service. |
| `ServiceFee` · `id`, `serviceTypeId`, `serviceType` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `ServiceFee` · `amount`, `createdAt`, `paymentFeeLines` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **CertificationRequest** | Domain Entity | CTC intake needs quantity before billing | Require positive copyCount, use the parent filing’s required sourceTdId. |
| `CertificationRequest` · `certificationType` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `CertificationRequest` · `serviceTypeId`, `status`, `clientId`, `requestorId`, `serviceType`, `client`, `requestor` | Missing Invariant | Split ownership and obsolete workflows | Move service, owner, filer and status to ServiceRequest. |
| `CertificationRequest` · `issuedAt`, `payment` | Missing Invariant | Single payment and ambiguous issue clock | Use parent OPs, print and release times. |
| `CertificationRequest` · `tctNumber` | Admin-UI Artifact | Copied title | Resolve via source TD. |
| `CertificationRequest` · `assignedStaffId`, `assignedStaff` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `CertificationRequest` · `serviceRequest` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `CertificationRequest` · `id`, `createdAt`, `updatedAt`, `certificationRecord` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **RefSmvRate** | Parked | Simple class and current flag omit QC SMV dimensions | Redesign for version/ordinance, barangay, street, free subclass and separate assessment levels. |
| `RefSmvRate` · `id`, `ordinanceNo`, `propertyKind`, `classCode`, `constructionType`, `baseUnitValue`, `unitOfMeasure`, `effectiveFrom`, `effectiveTo`, `isCurrent`, `createdAt`, `taxDeclarations`, `improvements` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **TaxDeclarationRequest** | Domain Entity | Missing penalty and mailing clocks | Add tctIssuedAt, rdReleasedAt, deedDate, scheduledReleaseAt, mailDueAt and forwardedForMailingAt. |
| `TaxDeclarationRequest` · `transactionType` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `TaxDeclarationRequest` · `propertyAddress`, `taxDeclarationNumber`, `newTaxDeclarationNumber` | Admin-UI Artifact | Duplicated screen/file metadata | Resolve via Property, TD and typed DocumentOutput. |
| `TaxDeclarationRequest` · `serviceTypeId`, `status`, `clientId`, `requestorId`, `serviceType`, `client`, `requestor` | Missing Invariant | Split ownership and obsolete workflows | Move service, owner, filer and status to ServiceRequest. |
| `TaxDeclarationRequest` · `cityAssessorApprovedAt`, `finalSignatureAt`, `releasedAt` | Missing Invariant | Competing legal clocks | Use TD approval, actual output release and event history. |
| `TaxDeclarationRequest` · `eCARNumber` | Domain Entity | Transfer proof reference | Normalize to ecarNumber. |
| `TaxDeclarationRequest` · `claimingStubNumber`, `routingSlipNumber`, `assignedAppraiserId`, `authorityToInspectNo`, `assignedAppraiser` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `TaxDeclarationRequest` · `serviceRequest` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `TaxDeclarationRequest` · `id`, `tctNumber`, `createdAt`, `updatedAt`, `faasRecord` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Payment** | Domain Entity | One certification-only OP blocks penalties | Allow many OPs per base request; require issuer, OR verification tuple and both timestamps. |
| `Payment` · `requestId`, `request` | Missing Invariant | Unique certification FK with cascade | Nonunique indexed ServiceRequest FK with Restrict. |
| `Payment` · `orderOfPaymentNo`, `officialReceiptNo`, `amount`, `status` | Missing Invariant | Optional issue data and collection states | Unique required OP, amount and unique nullable OR. ORDER_ISSUED to OR_VERIFIED. |
| `Payment` · `collectorId`, `paidAt`, `collector` | Missing Invariant | OCAs does not collect | Replace with issuer, verifier and respective times. |
| `Payment` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `Payment` · `paymentMethod` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `Payment` · `id` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `Payment` · `feeLines` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **PaymentFeeLine** | Domain Entity | OP detail and price snapshot | Keep composite UUID pair, add createdAt, freeze on issue; attribute via issuance event. |
| `PaymentFeeLine` · `quantity`, `unitAmount`, `lineTotal` | Missing Invariant | Generated-column drift | Store transaction-computed Decimal quantity × price with SQL CHECK, not a generated column. |
| `PaymentFeeLine` · `paymentId`, `feeId`, `payment`, `fee` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| **CertificationRecord** | Domain Entity | Printed CTC is distinct from intake | Record print and pre-approval time and actor; one per CTC request. |
| `CertificationRecord` · `certificationType` | Admin-UI Artifact | Display copies or redundant discriminator; SLA varies by channel | Derive from stable role, service and fee codes and QC catalogs. |
| `CertificationRecord` · `copyCount` | Admin-UI Artifact | Late duplication of billing quantity | Freeze on request at OP. |
| `CertificationRecord` · `initialedById`, `initialedAt`, `initialedBy` | Missing Invariant | Unclear approval stage | Use preApprovedById, relation and timestamp. |
| `CertificationRecord` · `createdById`, `updatedById`, `createdBy`, `updatedBy` | Missing Invariant | Optional attribution misses intervening actions | Require transactional actor log instead. |
| `CertificationRecord` · `drySealAffixed`, `drySealAffixedAt`, `signedById`, `signedAt`, `signedBy` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `CertificationRecord` · `id`, `requestId`, `request` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `CertificationRecord` · `certificationNumber`, `createdAt`, `updatedAt`, `documentOutputs` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **FaasRecord** | Domain Entity | Mandatory even without inspection | Require transfer FK and preparer; track reviewer, approval, FAAS output and one TD. |
| `FaasRecord` · `faasSheetFilePath` | Admin-UI Artifact | Duplicated screen/file metadata | Resolve via Property, TD and typed DocumentOutput. |
| `FaasRecord` · `taxDeclaration` | Missing Invariant | List contradicts unique FK | TaxDeclaration? inverse of optional unique faasRecordId. |
| `FaasRecord` · `createdById`, `updatedById`, `createdBy`, `updatedBy` | Missing Invariant | Optional attribution misses intervening actions | Require transactional actor log instead. |
| `FaasRecord` · `inspectionDate`, `inspection` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `FaasRecord` · `id`, `requestId`, `appraiserId`, `approvedById`, `request`, `appraiser`, `approvedBy` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `FaasRecord` · `faasSheetNumber`, `marketValue`, `assessedValue`, `approvedAt`, `createdAt`, `updatedAt` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **PropertyInspection** | Parked | Neither service requires inspection | Defer inspector, schedule and authority. |
| `PropertyInspection` · `id`, `faasRecordId`, `inspectorId`, `authorityToInspectNo`, `status`, `scheduledDate`, `scheduledTimeStart`, `scheduledTimeEnd`, `actualDate`, `actualTimeStart`, `actualTimeEnd`, `cancellationReason`, `remarks`, `createdAt`, `updatedAt`, `faasRecord`, `inspector` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **TaxDeclaration** | Domain Entity | No full RPIS or approval data | Add declaredOwnerId, titleNumber, effectivityYear/Quarter, taxability, exemptionReason, exemptionProofReference, memoranda, approvedById and approvedAt. |
| `TaxDeclaration` · `tdNumber`, `declaredArea`, `assessmentLevel`, `marketValue`, `assessedValue`, `status` | Missing Invariant | Nullable valuation, active by default and duplicate numbers | Require values, globally unique number and DRAFT until final approval/posting. |
| `TaxDeclaration` · `createdById`, `updatedById`, `createdBy`, `updatedBy` | Missing Invariant | Optional attribution misses intervening actions | Require transactional actor log instead. |
| `TaxDeclaration` · `smvId`, `classification`, `subClassification`, `actualUseCode`, `smvRate`, `parentLineages`, `childLineages`, `propertyImprovements` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `TaxDeclaration` · `id`, `propertyId`, `faasRecordId`, `property`, `faasRecord` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `TaxDeclaration` · `createdAt`, `updatedAt`, `documentOutputs` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **TdLineage** | Parked | Split and merge graph unnecessary | Defer lineage and its inverse links. |
| `TdLineage` · `parentTdId`, `childTdId`, `lineageType`, `createdAt`, `updatedAt`, `createdById`, `updatedById`, `parentTd`, `childTd`, `createdBy`, `updatedBy` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **TaxMap** | Parked | No GIS in these services | Defer mapping and map outputs. |
| `TaxMap` · `id`, `propertyId`, `mapSheetNumber`, `revisionDate`, `createdAt`, `updatedAt`, `property`, `documentOutputs` | Parked | Outside both paths | Preserve in backlog; review before promotion. |
| **DocumentUpload** | Domain Entity | Unattributed evidence | Append versions with uploader FK and case-specific proof types. |
| `DocumentUpload` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `DocumentUpload` · `id`, `requestId`, `request` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `DocumentUpload` · `documentType`, `originalName`, `storagePath`, `fileSizeBytes`, `mimeType`, `uploadedAt` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **DocumentOutput** | Domain Entity | Print wrongly implies release | Add FAAS link, createdAt and updatedAt, constrain output parent and release time. |
| `DocumentOutput` · `documentSubtype` | Admin-UI Artifact | Duplicated screen/file metadata | Resolve via Property, TD and typed DocumentOutput. |
| `DocumentOutput` · `documentType`, `storagePath`, `releasedAt` | Missing Invariant | Release defaults to generation | Require stored typed output; only set time on actual handover. |
| `DocumentOutput` · `deletedAt` | Missing Invariant | Undefined erasure rules | Remove blanket soft delete; retain evidence under ADR-004. |
| `DocumentOutput` · `taxMapId`, `taxMap` | Parked | Unsupported assignment, inspection, valuation, collection, seal/signature, mapping or later relationship | Exclude from these two paths; see model scope above. |
| `DocumentOutput` · `id`, `requestId`, `certificationRecordId`, `taxDeclarationId`, `request`, `certificationRecord`, `taxDeclaration` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| **TransactionLog** | Domain Entity | Immutability not enforced by comment | Write once; require actor, target and minimized snapshot. Permit null request only for non-case audit. |
| `TransactionLog` · `personnelId`, `personnel` | Missing Invariant | Missing physical mapping/index | Add @map("personnel_id"), indexed FK and validate actor match. |
| `TransactionLog` · `fromStatus`, `toStatus`, `formDataSnapshot` | Missing Invariant | Free text and empty default | Typed case states and explicit snapshot on every event. |
| `TransactionLog` · `id`, `requestId`, `actorId`, `request`, `actor` | Missing Invariant | Key type, indexing, optionality or deletion policy | Use UUIDs, explicit FK indexes and Restrict on retained links; apply model rules above. |
| `TransactionLog` · `actionPerformed`, `remarks`, `createdAt` | Domain Entity | In-scope data or inverse | Retain under model controls above. |
| **Notification** | Parked | Delivery queue not needed for evidence | Park queue; log actual notice channel, time and proof. |
| `Notification` · `id`, `requestId`, `sentById`, `channel`, `recipient`, `subject`, `body`, `status`, `sentAt`, `errorDetail`, `createdAt`, `request`, `sentBy` | Parked | Outside both paths | Preserve in backlog; review before promotion. |

## Schema controls and runtime obligations

- **Ownership (ADR-001/003):** one QC office. Role, ServiceType and ServiceFee are QC reference data. Bind profile to account. Citizen reads follow requestor → citizenProfile → userAccount, never name, TIN, tracking number or owner lookup. No automatic kiosk access or retroactive relinking of contacts. Authorize property and owner data through the verified case and staff scope, not reverse traversal. Children resolve to case directly or through subtype, FAAS or payment. Verify matching subject, source TD, owner/capacity, fee service and output parent in one transaction. Check live matrix role, division, service, station and permission together.
- **Prisma (ADR-002):** UUID keys including shared subtype IDs and composite fee-line key. Explicit leading FK indexes, including unique links. Predicates include division/role, lead division → service/status/submission queue, filer chronology, compliance deadline, pending mail handoff, open OPs, checklist and audit history. Restrict deletes/updates on referenced keys; this alone does not stop direct row deletion.
- **SQL and deployment controls (ADR-004/005):** `CREATE UNIQUE INDEX uq_live_identifier ON user_account(identifier) WHERE deleted_at IS NULL;` instead of global login uniqueness. Keep PIN, tracking, TD, OP and OR identifiers reserved. Check matrix role/division and service/lead pairs, positive copy counts and fees, exact line totals, OR and RPT verification tuples, approval pairs, valid quarter, exemption proof and output kind/parent XOR. Deny runtime deletion of protected rows; deny UPDATE/DELETE/TRUNCATE on logs, uploads and issued lines with non-owner grants and mutation-rejecting triggers. Freeze posted content and issued amounts. No purge schedule inferred.
- **Actor history:** All mutable tables require createdAt/updatedAt. Append-only exceptions: DocumentUpload (uploadedAt), PaymentFeeLine and TransactionLog (createdAt). In the same transaction as every mutation, transition, verification, fee, decision, notice and release, require a log with actor, matching personnel for staff, role/division at event time, target ID, action, timestamp and redacted formDataSnapshot. Include case ID on every case event, before/after states on transitions and deficiency remarks on returns. Log regulated disclosures; never copy raw TINs, credentials, IDs or contact details into snapshots. Failed audit aborts the action. Lock against stale state and duplicate disposition.

## Service constraints beyond the enum union

1. Require exactly one matching subtype. ONLINE_PORTAL or ON_PREMISE_KIOSK → SUBMITTED → optional special hold → UNDER_EVALUATION. Verify iDeclare and applicable `standardDocuments` by service. Require filing-specific notarized SPA/authorization letter or corporate board resolution/secretary certificate plus GIS; no extension unless explicit. Hold ≥5,000 sqm land, disputes, court orders, overlapping claims, bulk and other special cases for clearance under decision 10; no ordinary bypass or 5.0 implementation.
2. Both tracks: deficiencies → RETURNED_FOR_COMPLIANCE with remarks and notice evidence. Preserve each cycle. Timely resubmission → evaluation; discard only after 15 working days from notification without compliance. Roll statutory/compliance deadlines past weekends and declared holidays. Start processing only upon completeness. Verify current RPT through query with actor/time, not by receipt upload or fee OR alone.
3. **2.1** ARMD ASSESSMENT_CLERK_III verifies source TD and RPT → RECORD_AND_RPT_VERIFIED → ORDER_OF_PAYMENT_ISSUED (`SECRETARY_FEE_CTC_TD`, PHP 100 × copies). ARMD ASSESSMENT_CLERK_II verifies CTO OR → PAYMENT_VERIFIED → DOCUMENT_PRINTED → PRE_APPROVED → READY_FOR_RELEASE → RELEASED. No extra seal or signature stage.
4. **1.1** PVSD LAOO_EVALUATOR checks documents, title, deed and RPT. Use decision 3, never the deed date. Only beyond the applicable deadline issue `LATE_FILING_PENALTY` PHP 2,000 once per request → AWAITING_PAYMENT until verified OR. Otherwise skip OP. For both services compute `lineTotal = quantity × unitAmount` and OP sum atomically using Decimal snapshots. Guard duplicate issuance and verify all applicable OPs before advancement. No CTO collection ledger.
5. **Stations:** 1 manual FAAS (DATA_CONTROLLER/TAX_MAPPER/LAOO_EVALUATOR) → 2 EDP encode/print → 3 authorized LAOO/section or division lead review → 4 COMPUTER_OPERATOR/SECTION_CHIEF print NOA and draft TD → 5 ASST_CITY_ASSESSOR_OPS pre-approves both → 6 City Assessor final approval → Computer Operator posting. Require distinct output records and posting evidence.
6. **TD release:** ARMD notifies by email/SMS, checks ID/SPA and records original TD recipient signature evidence before releasing owner's copy. Choose RELEASED or, if unclaimed five days after scheduled release, FORWARDED_FOR_MAILING to ADMIN Records. Mailing is not personal release.

## RPIS and gate boundary

QC rules §5: 1 PIN, 3 kind, 9 location and 10 boundaries via Property; 4–5 name/company and TIN via TD declaredOwner; 2 number, 8 title, 11 taxability, 12–13 market and assessed values, 14 land/floor area, 15 memoranda, 16–17 City Assessor and approval time, 18 effectivity year on TD. Standard effectivity Jan 1 succeeding year (Q1); exempt requires category and proof. Preserve issued evidence against later master-data edits. **Not a complete export:** 6–7 administrator/beneficial user and TIN, plus co-ownership extensions, await PropertyStakeholder redesign.

**Boundary:** Apply the clean baseline only to an empty isolated target, never over shared migration history. Runtime authorization, working-day calculations and transactional workflows remain application tasks, not schema guarantees.

<!-- Paste this file into a fresh Astra session. Corrected against main at e703b68 (PR #13 and #15 merged). -->

# Slice 1 — Task 4: Service `1.1` (Issuance of a New Tax Declaration — Transfer of Ownership)

You are executing Task 4 under `ORCHESTRATOR_CORE.md`, `docs/ADR_GATES.md`, `prompts/FEATURE_WRITER.md`, `SCHEMA_AUDIT.md`, `docs/SLICE1_DECISION_REGISTER.md`, and Accepted `ADR-001`–`ADR-007`.

**Read §12 before you start.** It lists nine binding corrections that differ from an earlier draft of this task. They resolve contradictions with code already on `main` and with decisions the project owner approved on 2026-12-19. Do not "simplify" them back.

---

## 1. Mission and scope

Implement the Service `1.1` backend vertical in `src/modules/tax-declarations/`, wired into `src/app.module.ts`, with Vitest unit and e2e tests — delivered as the serial patches defined in §2, not as one change.

In scope: intake, evaluation, compliance loop, RPT gate, late-filing penalty gate, Stations 1–6 (with the split authority on Station 6), atomic transfer posting, ARMD release and the 5-day mail handoff.

Out of scope, do not touch: Gate B findings `H-07` (error envelope, request-correlated logging, DB readiness, intake idempotency, CI boundary check), `B-02` (native PostgreSQL acceptance suite), any ADR-008 integration, Service `1.2`/`1.5`, and any change to Service `2.1` behavior.

## 2. Budget, delivery, and verification

- Governance cap applies to every patch: **≤ 10 files and ≤ 400 net lines** (`AGENTS.md` rule 6, `ORCHESTRATOR_CORE.md`). The earlier one-session override (14 files / 3,500 lines) is withdrawn. Halt and decompose rather than exceed it.
- Deliver as **seven serial patches**, each independently verified before the next begins. Do not write a later patch's code in an earlier one.
  1. module skeleton, intake, transferee and authority handling, special-routing hold, and shared test fixtures.
     - **Patch 1 write-scope exception (owner approved):** `src/modules/requests/requests.service.ts` only for optional authority-upload metadata on `createIntakeRequest`. Bind the upload to the new request in the caller’s transaction and attribute it to the authenticated filer or assisting staff member. Preserve Service `2.1` behavior without metadata. No broader Requests refactor, permission change, or schema change.
  2. the 60-day late-filing clock helper and the derived lateness used by every gate.
  3. evaluate, return-for-compliance, resubmit, discard, and the compliance audit trail.
  4. verify-rpt (the D8 port), complete-evaluation, and the D2/D3 payments edits with their tests.
  5. Stations 1–5, the `FaasRecord`, and the `DRAFT` TD with its outputs.
  6. the Station 6 split and atomic posting.
  7. ready-for-release, release, forward-for-mailing, and the register update.
- Each patch ends with its own `npm test`, `npm run test:e2e`, lint, typecheck and `git diff --check`, plus a cold Verifier pass. Do not start patch *n+1* until patch *n* is verified.
- Work on branch `feat/slice1-task4-service-1-1`. **Do not run `git push`.** Do not commit to `main`.
- Do not mark Gate B passed.
- Each patch ends with the report in §11 and a separate cold Verifier session reviewing that patch's raw diff against `AGENTS.md` rule 5; you do not self-approve any patch.

## 3. Read these first, and extract the exact names

Do not use `codebase-memory-mcp`. Read the files.

1. `prisma/schema.prisma` — exact `RequestStatus`, `Taxability`, `TaxDeclarationStatus`, `FilingCapacity`, `FeeCode`, `OutputKind`; models `ServiceRequest`, `TaxDeclarationRequest`, `FaasRecord`, `TaxDeclaration`, `Property`, `PropertyOwner`, `Requestor`, `DocumentUpload`, `DocumentOutput`, `Payment`, `PaymentFeeLine`, `ServiceFee`, `TransactionLog`. Note every required column and every `@unique`.
2. `prisma/seed.ts` — Service `1.1` (`TRANSFER`), the `LATE_FILING_PENALTY` fee, QC roles, the sample property, and the legacy `ACTIVE` TD with `faasRecordId = null`.
3. `docs/DOMAIN_RULES_QC.md` §2, §4 — the 60-day rule, the ₱2,000 penalty, the Stations 1–6 sequence, the 5-day mail handoff.
4. `docs/qc-services.json` (Service `1.1`), `docs/qc-rbac-matrix.json` (roles, permissions, divisions), `SCHEMA_AUDIT.md` Decisions 1–10.
5. `src/modules/payments/payments.service.ts` — especially `PAYMENT_FLOWS`, `OR_VERIFIER_DIVISIONS`, `issueOrderOfPaymentInTx`, `verifyOfficialReceiptInTx`, `assertRequiredFeeSettledInTx`, `isUniqueViolation`, `paymentSelect`.
6. `src/modules/certifications/certifications.service.ts`, `.controller.ts`, `.dto.ts`, `.spec.ts`, and `test/service-2-1.e2e-spec.ts` — mirror the module conventions, the `FilingAuthorityDto` pattern, the interim compliance loop, the Decimal projection, the `P2002` mapping, and the CSRF e2e setup.
7. `src/modules/requests/requests.service.ts` (`transition`, `findRequestForActor`, `clearSpecialRouting`, `assertNotHeld`, `assertNotTerminal`), `audit-log.service.ts`, `working-days.ts`, `special-routing.ts`.
8. `src/app.module.ts`, `src/app.setup.ts` (`configureApp`), `src/modules/identity/identity.module.ts`, `src/modules/payments/payments.module.ts`.

## 4. Locked files and hygiene

- Do not edit: `package.json`, `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`, `docs/qc-rbac-matrix.json`, `docs/qc-services.json`, `AGENTS.md`, `src/config/env.ts`, `src/prisma/`, `src/app.setup.ts`.
- Keep `app.useSecurityHeaders()` and `app.enableCsrfProtection()` untouched.
- No new dependencies. No float money math: use `Prisma.Decimal` for money and area, and project `Decimal` fields to decimal strings in DTOs.
- Zero `as any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `.skip`, `.only`, empty `catch {}`.
- ESM + NodeNext: every relative import carries a `.js` specifier. Vitest only.
- `TaxDeclarationsModule` imports `PrismaModule`, `IdentityModule`, `RequestsModule`, `PaymentsModule` explicitly. Keep `PrismaModule` non-global and lazily connected.
- **Module seams:** `TaxDeclarationsService` must not read or write `tx.payment` or `tx.paymentFeeLine`. All payment state goes through `PaymentsService` transaction-aware methods. Every status change goes through `RequestsService.transition` inside the same `tx`.

## 5. Binding decisions — do not infer these

**D1 — Ownership mapping (APPROVED 2026-12-19: Option A).** Intake creates the transferee `PropertyOwner` and sets `ServiceRequest.ownerId` to it; the transferor is `sourceTd.declaredOwnerId`. Posting sets `Property.ownerId` and `TaxDeclaration.declaredOwnerId` from `request.ownerId`, inside the posting transaction and nowhere else. `ownerId` therefore means "owner at filing" for `2.1` and "new owner" for `1.1`, and the owner accepted that asymmetry explicitly. Do not use `sourceTd.property.ownerId` as the request owner the way `2.1` intake does. Test that `Property.ownerId` is unchanged at intake, evaluation and print, and changes only in posting.

**D2 — OR verifier divisions.** `OR_VERIFIER_DIVISIONS.TRANSFER` is currently `['PVSD', 'ARMD']` and must become `['PVSD']`: the `1.1` late-filing receipt is verified by PVSD `LAOO_EVALUATOR` holding `payment:verify_or`. This changes an authorization boundary, so take it through the RBAC gate in `docs/ADR_GATES.md` rather than treating it as a code tweak. Keep `CTC_TD: ['ARMD']` exactly as it is, and update `payments.spec.ts` in the same patch. Tests must show ARMD denied on a `1.1` OR and still authorized on a `2.1` OR.

**D3 — Late-filing payment invariants live in `PaymentsService`, and the accepted rule is one OP per request.** `SCHEMA_AUDIT.md` §4 is the authority: issue `LATE_FILING_PENALTY` "PHP 2,000 once per request", "otherwise skip OP", compute `lineTotal = quantity × unitAmount` and the OP sum atomically with Decimal snapshots, and "guard duplicate issuance and verify all applicable OPs before advancement". None of that is enforced for `1.1` today: `PAYMENT_FLOWS.TRANSFER` sets `orderIssuedStatus: null`, `receiptVerifiedStatus: null`, `singleOrderPerRequest: false`, and `assertRequiredFeeSettledInTx` returns `required: null`. Do not enforce it from the tax-declarations module (that would read `tx.payment` and breach the seam). In the same authorized payments edit:
  - allow **exactly one** `LATE_FILING_PENALTY` order per request, priced from the seeded fee at quantity `1`; reject a caller-supplied fee code, quantity or amount that differs (`400`/`409`), and reject a second order **even after the first is `OR_VERIFIED`** (`409`);
  - allow an order only when `request.status === 'AWAITING_PAYMENT'` (the `orderIssuableFrom` flow guard already encodes this) **and** no payment for the request is already `ORDER_ISSUED` or `OR_VERIFIED`; otherwise `409`. Do **not** compute lateness inside `PaymentsService` — that would read `taxDeclarationRequest` and breach the seam. The tax-declarations module is what places a late request in `AWAITING_PAYMENT` and keeps a timely one out of it, so a timely request never reaches the order path or `assertRequiredFeeSettledInTx`;
  - add a `TRANSFER` branch to `assertRequiredFeeSettledInTx` that computes the required amount exactly as `ctcRequiredAmountInTx` does for `2.1`, rejects settlement below it, and rejects any open `ORDER_ISSUED`;
  - advancement requires the verified receipt: no order, no receipt, or a short settlement blocks it;
  - serialize the duplicate check with the insert on the same request row. Issuance leaves the request in `AWAITING_PAYMENT`, so a status predicate alone cannot stop a concurrent second order: call the existing private `lockRequestRow(tx, requestId, 'AWAITING_PAYMENT')` first, then count existing payments, then insert.
  All of it needs tests in `payments.spec.ts`, including a duplicate order after verification and an underpriced settlement.

**D4 — The late path's exit from `AWAITING_PAYMENT`.** Because `orderIssuedStatus` and `receiptVerifiedStatus` are `null` for `TRANSFER`, issuing the OP and verifying the OR do not move the request. The Station 1 endpoint is what moves a late case, and it accepts two entry states (§6). Do not add a separate "advance from payment" route.

**D5 — Column names and columns that do not exist.** Use `rdReleasedAt` (not `rdReleaseDate`), `scheduledReleaseAt` (not `scheduledReleaseDate`), `mailDueAt` (not `mailingEligibleAt`), and `TaxDeclaration.tdNumber` (not `newTaxDeclarationNumber`). There is no `newOwnerId`, no transfer-tax-receipt column, and no claimant/recipient/acknowledgement columns. Recipient identity, valid ID and SPA details go in the `TransactionLog` snapshot; release time goes in `DocumentOutput.releasedAt`. A transfer-tax receipt reference, if collected, is a `DocumentUpload` row with its own `documentType`.

**D6 — `assessmentLevel` is derived at Station 4, and the TD's required columns.** `TaxDeclaration.assessmentLevel` is `Decimal(5,4)` NOT NULL with no input column anywhere. Because the `DRAFT` TD is created at Station 4 (D7), the value must be computed **there**, as `assessedValue ÷ marketValue` quantized to 4 decimals with `Prisma.Decimal`; posting re-derives it from the `FaasRecord` and returns `409` if the stored draft value disagrees. Station 1 must reject a FAAS where `marketValue <= 0` or `assessedValue > marketValue` (`400`). The new TD also requires `titleNumber` (from `TaxDeclarationRequest.tctNumber`), `declaredArea` (copied from `sourceTd.declaredArea`), `effectivityQuarter` (1–4, from Station 4), and `memoranda` (Station 4 input, default `''`). An `EXEMPT` TD requires **both** `exemptionReason` and `exemptionProofReference`, because the schema's SQL check rejects an exempt row without category and proof.

**D7 — Station 4 creates a `DRAFT` `TaxDeclaration`; posting activates it.** `TaxDeclarationStatus.DRAFT` exists for exactly this, the schema comment on `previousTdId` says it is "set at posting, not when printing a draft", and `DocumentOutput` requires a TD parent for `TD`/`NOA` rows. So Station 4 creates the `DRAFT` TD (with `tdNumber`, title, area, values, year/quarter, taxability, exemption, memoranda) plus its `TD` and `NOA` `DocumentOutput` rows carrying `storagePath` from the DTO. Station 6B activates that row rather than inserting a new one. Find the draft through `DocumentOutput` where `requestId` matches and `documentType = 'TD'`; if it already exists, Station 4 returns `409` instead of creating a second draft.

**D8 — RPT verification is fail-closed.** The caller must not assert the RPT result. Define an injectable port (`RPT_VERIFICATION_SOURCE`, a small interface plus injection token) whose production implementation is **unconfigured and refuses** (`409`, nothing written, no status change). A synthetic implementation is wired only in tests. This implements the owner's decisions 5C and 6A: an unavailable, disabled or unconfigured source leaves the case unverified and unable to advance, and synthetic results never let a real case advance. Consequence: on `main` a real `1.1` case cannot pass `verify-rpt`. That is the approved posture, not a bug — do not add a bypass. Do not add an attestation route in this task; record it as a register item in §11.

**D9 — The `1.1` compliance loop mirrors the merged interim notice behavior (APPROVED for `1.1`, 2026-12-19).** `main` now carries it in `certifications.service.ts` (PR #13, merged as `126dd73`): `return-for-compliance` records the deficiency and the audit event and leaves `complianceNotifiedAt`/`complianceDueAt` null; `resubmit` stays open and never enforces a stored deadline; `discard` returns `409` with no status change and no discard log. Mirror that behavior for `1.1`, including preserving the replaced dates in the audit snapshot, treating any delivery reference as unverified, and keeping the original `submittedAt` untouched so the separate 60-day penalty clock is unaffected. Do not reintroduce the older deadline-at-return pattern. Note that `SCHEMA_AUDIT.md` §2 still reads "discard only after 15 working days from notification"; the owner's interim decision supersedes that for both services and the register records the supersession, so follow the decision and add no deadline comparison.

## 6. Status map (binding)

Statuses mean "last completed step", except `STATION_1_MANUAL_FAAS`, which is the pipeline entry state.

| Action | Entry | Exit |
|---|---|---|
| intake, no hold trigger | — | `SUBMITTED` |
| intake, hold trigger | — | `HELD_FOR_SPECIAL_ROUTING` |
| clear hold (existing `/requests/:id/special-routing/clear`) | `HELD_FOR_SPECIAL_ROUTING` | `SUBMITTED` |
| evaluate | `SUBMITTED` | `UNDER_EVALUATION` |
| return-for-compliance | `UNDER_EVALUATION` | `RETURNED_FOR_COMPLIANCE` |
| resubmit | `RETURNED_FOR_COMPLIANCE` | `UNDER_EVALUATION` |
| discard | `RETURNED_FOR_COMPLIANCE` | none — `409` (D9) |
| verify-rpt | `UNDER_EVALUATION` | `RECORD_AND_RPT_VERIFIED` |
| complete-evaluation, timely | `RECORD_AND_RPT_VERIFIED` | `STATION_1_MANUAL_FAAS` |
| complete-evaluation, late | `RECORD_AND_RPT_VERIFIED` | `AWAITING_PAYMENT` |
| Station 1 | `STATION_1_MANUAL_FAAS` or `AWAITING_PAYMENT` | `STATION_1_MANUAL_FAAS` |
| Station 2 | `STATION_1_MANUAL_FAAS` | `STATION_2_FAAS_ENCODED` |
| Station 3 | `STATION_2_FAAS_ENCODED` | `STATION_3_FAAS_APPROVED` |
| Station 4 | `STATION_3_FAAS_APPROVED` | `STATION_4_TD_NOA_PRINTED` |
| Station 5 | `STATION_4_TD_NOA_PRINTED` | `STATION_5_PRE_APPROVED` |
| Station 6A | `STATION_5_PRE_APPROVED` | `STATION_6_APPROVED` |
| Station 6B | `STATION_6_APPROVED` | `STATION_6_APPROVED_AND_POSTED` |
| ready-for-release | `STATION_6_APPROVED_AND_POSTED` | `READY_FOR_RELEASE` |
| release | `READY_FOR_RELEASE` | `RELEASED` |
| forward-for-mailing | `READY_FOR_RELEASE` | `FORWARDED_FOR_MAILING` |

`UNDER_EVALUATION` is screening. The completeness decision changes no status, so it does not appear in this map: `verify-rpt` is the transition that ends screening.

Station 1's timely entry and exit are the same status; still claim it through `RequestsService.transition` so the write is atomic and logged. Express the whole map as `ALLOWED_TD_TRANSFER_TRANSITIONS` and assert it covers exactly these pairs. Do not use `PRE_APPROVED`, `DOCUMENT_PRINTED`, `ORDER_OF_PAYMENT_ISSUED` or `PAYMENT_VERIFIED` for `1.1`; they belong to `2.1`.

## 7. Route, permission and division table (binding)

Every route first: resolve the request through `findRequestForActor`, require the `TaxDeclarationRequest` subtype and `serviceType.code === 'TRANSFER'` (`400` otherwise), reject terminal states, and reject a held request (`409`) except on clearance. Division is checked in addition to the matrix permission, using `principal.division`.

| Route | Permission | Divisions allowed |
|---|---|---|
| `POST /tax-declarations/transfer` | `request:create_own` (self) or `request:intake_assist` (staff) | any; staff-assisted sets `Requestor.citizenProfileId = null` |
| `POST /tax-declarations/:id/evaluate` | `request:evaluate` | `PVSD` |
| `POST /tax-declarations/:id/return-for-compliance` | `request:return_for_compliance` | `PVSD` |
| `POST /tax-declarations/:id/resubmit` | `request:create_own` (own case) or `request:intake_assist` | any |
| `POST /tax-declarations/:id/discard` | `request:discard_non_compliance` | `PVSD` |
| `POST /tax-declarations/:id/verify-rpt` | `request:verify_rpt_payment` | `PVSD` |
| `POST /tax-declarations/:id/complete-evaluation` | `request:evaluate` | `PVSD` |
| `POST /tax-declarations/:id/station-1/manual-faas` | `faas:prepare_manual` | `PVSD`, `EDP`, `TMD` |
| `POST /tax-declarations/:id/station-2/encode-faas` | `faas:encode_print` | `EDP` |
| `POST /tax-declarations/:id/station-3/approve-faas` | `faas:review_approve` | `PVSD`, `PAD` |
| `POST /tax-declarations/:id/station-4/print-td` | `td:print_noa_and_td` | `EDP`, `PVSD` |
| `POST /tax-declarations/:id/station-5/pre-approve` | `td:pre_approve` | `OCA` |
| `POST /tax-declarations/:id/station-6/final-approve` | `td:final_approve` | `OCA` |
| `POST /tax-declarations/:id/station-6/post` | `td:post_approved` | `EDP` |
| `POST /tax-declarations/:id/ready-for-release` | `release:notify_applicant` | `ARMD`, `ADMIN` |
| `POST /tax-declarations/:id/release` | `release:handover_document` | `ARMD`, `ADMIN` |
| `POST /tax-declarations/:id/forward-for-mailing` | `release:forward_for_mailing` | `ARMD`, `ADMIN` |

Rationale you must preserve: the station divisions follow `SCHEMA_AUDIT.md` §5 rather than convenience — Station 1 is DATA_CONTROLLER/TAX_MAPPER/LAOO_EVALUATOR, Station 3 is LAOO or a section/division lead, Station 4 is COMPUTER_OPERATOR/SECTION_CHIEF. Several permissions are held across divisions (`request:evaluate` by ARMD/EDP/ADMIN, and all three `release:*` by EDP `DATA_CONTROLLER` and TMD `TAX_MAPPER`), so the division column is what keeps the wrong role out: the release routes are ARMD and ADMIN only, and EDP and TMD must be refused there even though the matrix grants them the permission. Station 6 needs no division reasoning to be safe — `CITY_ASSESSOR` holds only `td:final_approve` and `COMPUTER_OPERATOR` only `td:post_approved` — but assert both `403`s anyway.

## 8. Domain rules

**60-day late-filing clock.** Pure, injectable-clock helper plus the shared holiday calendar. Clock start is `rdReleasedAt` **only when** `rdReleaseReference` is present (Acknowledgement Slip / EPEB No.); otherwise `tctIssuedAt`. Due date is `extendToNextWorkingDay(clockStart + 60 calendar days, holidays)`. Late iff the initial `submittedAt` is after the due date. `submittedAt` is written once at intake and never changes on resubmit; `documentsCompletedAt` is separate. Lateness is recomputed from stored data, never persisted as a flag. If both clock inputs are null, `complete-evaluation` returns `400` — lateness is undecidable and the penalty gate cannot be evaluated.

**Special-routing hold.** For the 5,000 sqm threshold, use `Property.lotAreaSqm` whenever non-null, even if the source TD disagrees. Only when it is null and `Property.propertyType === 'LAND'` use `sourceTd.declaredArea`. For other property types with no lot area, pass null: a declared floor or equipment area is not land area. Reuse `specialRoutingReasons` with that area and the DTO's dispute/court-order/overlap/bulk flags. On any reason, create the request in `HELD_FOR_SPECIAL_ROUTING` and store `specialRoutingReason`; otherwise `SUBMITTED`. Held requests are blocked from every route except the existing clearance route.

**Documentary screening, and where the gate sits.** `UNDER_EVALUATION` is screening, not substantive processing and not the start of a processing clock. `evaluate` deliberately stays open to incomplete cases: staff must be able to inspect them and return them for compliance, so gating entry to `evaluate` would strand exactly the cases that need returning.

The completeness gate is at the **exit from screening, before `verify-rpt` advances**. `verify-rpt` requires a recorded screening decision of "complete" for the request and is `409` without one. `complete-evaluation` relies on that gated transition and does not run the checklist again.

An authorized staff member records the decision against the case, with no new table and no automated verification: append one `TransactionLog` entry (action `DOCUMENTS_SCREENED`) whose snapshot carries `complete` plus one row per item with `documentType`, `outcome` (`PRESENT_VERIFIED`, `NOT_APPLICABLE` with a reason, or `MISSING`) and `remarks`. `complete` is true only when nothing is `MISSING` and every `NOT_APPLICABLE` carries a reason. Because that entry is the gate, `verify-rpt` must read the latest `DOCUMENTS_SCREENED` entry **and require it to postdate the most recent return-for-compliance**, otherwise a decision from before a compliance cycle would still authorize advancement. Add one narrow helper (`AuditLogService.latestEventFor(tx, requestId, action)`) rather than querying `tx.transactionLog` ad hoc.

The baseline checklist is `docs/qc-services.json:41–50`: the `requiredForms` entry (`iDeclare Easy Online Form`) plus the seven `standardDocuments` (`CTC_NEW_TCT_OR_CCT`, `NOTARIZED_DEED_OF_CONVEYANCE`, `BIR_ECAR`, `TRANSFER_TAX_RECEIPT_AND_BILL`, `PROPERTY_PHOTO_3X5_NON_CONDO`, `OWNER_GOV_ID_3_SIGNATURES`, `UPDATED_RPT_PAYMENT`), plus the representative-authority item whenever capacity is representative or corporate. An upload is the evidence for an item; no upload is `MISSING`, which blocks. Keep the codes in one exported constant with a test that reads the JSON and asserts they match, so drift fails loudly while the locked file stays untouched.

Applicability is decided by the reviewer, not derived by code: `PropertyKind` has no condo value (`LAND`, `BUILDING`, `MACHINERY`, `OTHER`), so `PROPERTY_PHOTO_3X5_NON_CONDO` cannot be conditionally required — a condo is recorded `NOT_APPLICABLE` with a reason. Log a property-unit-type column as a backlog item.

`UPDATED_RPT_PAYMENT` is an uploaded receipt and satisfies its checklist item only. It must never stand in for `verify-rpt`, whose result comes solely from the D8 source, and a settled RPT is never evidence of documentary completeness — an incomplete filing stays blocked however the RPT is paid.

Leave `documentsCompletedAt` untouched by screening: it remains the resubmission field it is in `2.1`, so a clean filing advances with it null, and advancement never requires it.

**Stations.** Station 1 records `FaasRecord` (appraiser attribution, normalized `faasSheetNumber`, `marketValue`, `assessedValue`) and rejects a held case, an unverified RPT, or a late case without a settled ₱2,000. It must also reject with `409` when a `FaasRecord` already exists for the request, and map `P2002` on `FaasRecord.requestId` to `409` — the unique constraint is the real guard against a double preparation. **Station 2 requires an existing `FaasRecord` for the request** — the timely path enters `STATION_1_MANUAL_FAAS` before Station 1 runs, so the status alone does not prove a FAAS exists; missing → `409`. Station 3 stamps `FaasRecord.approvedById`/`approvedAt`. Station 4 creates the `DRAFT` TD and its outputs (D7), computes `assessmentLevel` (D6), maps `P2002` on `tdNumber` to `409`, and requires both `exemptionReason` and `exemptionProofReference` when `taxability = 'EXEMPT'`. Station 5 records pre-approval attribution. **Station 6A approves the exact replacement TD:** it moves that row from `DRAFT` to `APPROVED` and writes `approvedById` and `approvedAt` on it, then logs the approval. It does **not** post the row and does **not** touch `Property.ownerId`. This is the legal shape — `td_approval` forbids approval fields on a row that stays `DRAFT`, while `td_posting` permits `APPROVED` with null `postedAt` and null `previousTdId`. **Station 6B requires that `APPROVED` row for this request**, not merely a `DRAFT` one and not a log entry, and activates it atomically; a missing or still-`DRAFT` row is `409`. Do not leave the TD in `DRAFT` until posting: if that is ever wanted, the audit event must be bound to the specific draft TD id rather than to the latest event for the request.

**Station 6B — atomic posting.** One `prisma.$transaction`, in this order:
1. Re-verify: no active hold, RPT verified, the replacement TD exists in `APPROVED` with `approvedById` and `approvedAt` set, and — when late — `PaymentsService.assertRequiredFeeSettledInTx`.
2. `RequestsService.transition` to `STATION_6_APPROVED_AND_POSTED` **first**, so a concurrent second post fails with `409`.
3. `updateMany({ where: { id: sourceTdId, status: 'ACTIVE' } })` → `SUPERSEDED`; assert `count === 1` else `409`. This must work for a legacy TD with `faasRecordId = null`.
4. Activate the approved TD: `status: 'ACTIVE'`, `previousTdId = sourceTdId`, `faasRecordId`, `declaredOwnerId = request.ownerId`, `postedById`, `postedAt`; leave the `approvedById`/`approvedAt` written at Station 6A untouched, and re-derive `assessmentLevel` from the `FaasRecord`, returning `409` if it disagrees with the stored draft value (D6). Map `P2002` to `409`.
5. `Property.ownerId = request.ownerId` (D1).
6. Assert the `TD` and `NOA` `DocumentOutput` rows from Station 4 exist for this request and TD; append `TransactionLog`. Any failure rolls back everything.

**Tax declaration visibility.** A TD is current only when `status = 'ACTIVE'`. The `APPROVED` row created between Station 6A and 6B is not current: it is visible only inside the authorized case workflow. Put the predicate in **one shared read path** — a single exported `currentTaxDeclarationWhere` / `findCurrentTaxDeclaration` used by every ordinary read — instead of trusting each endpoint to remember it. Ordinary lists, lookups by id or `tdNumber`, and source-TD selection must all exclude `DRAFT` and `APPROVED`; a deliberately authorized history query may include `SUPERSEDED`, and case workers may see `DRAFT`/`APPROVED` rows for the case they are handling (scoped by `requestId`). `2.1` already asserts `status === 'ACTIVE'` at both of its source-TD lookups; keep that behavior, and cover every ordinary read this module introduces plus the source-TD case.

**Database constraints you must satisfy.** These are enforced in `prisma/migrations/*/migration.sql`, so a violation arrives as a driver error rather than a validation message. Check them in the service and return `400`/`409` instead of letting them fire:
- `td_approval` — a `DRAFT` TD carries null `approvedById` and `approvedAt`; every other status carries both.
- `td_posting` — `postedAt` and `postedById` pair together; a `DRAFT` has null `postedAt` and null `previousTdId`; an `ACTIVE`/`SUPERSEDED` row with a `faasRecordId` must carry both `postedAt` and `previousTdId`, while a legacy row with null `faasRecordId` may carry neither.
- `normalized_td` and `td_quarter` — `tdNumber` upper-cased and trimmed, quarter between 1 and 4.
- `td_exemption` — `EXEMPT` needs a non-blank `exemptionReason` **and** `exemptionProofReference`.
- `output_parent` — exactly one parent; `TD` and `NOA` rows require `taxDeclarationId`.
- `rd_release_evidence` — `rdReleasedAt` and `rdReleaseReference` are both present or both absent, and the reference is non-blank.
- `rpt_verification` — `rptPaymentVerified` is true exactly when `rptVerifiedAt` and `rptVerifiedById` are both set, so write all three together.
- `or_verification` — an `OR_VERIFIED` payment carries receipt number, verifier and timestamp; an `ORDER_ISSUED` payment carries none of them.
- `payment_fee_line_total` — `lineTotal = quantity × unitAmount`.
- `faas_approval` — `approvedAt` and `approvedById` pair together.
- `special_routing_clearance` — status is `HELD_FOR_SPECIAL_ROUTING` exactly when a reason is set and no clearance exists; clearing needs both the timestamp and the clearing personnel.

**Release and mailing.** `ready-for-release` takes `scheduledReleaseAt`, computes `mailDueAt = extendToNextWorkingDay(scheduledReleaseAt + 5 calendar days, holidays)`, stores both, and records notification intent with `deliveryVerified: false` unless delivery evidence is supplied. `release` requires `READY_FOR_RELEASE`, validates the claimant's valid ID (and the SPA when a representative claims), sets `DocumentOutput.releasedAt`, and moves to `RELEASED`. The log snapshot records the **outcome** of that check plus a safe reference — for example `idVerified: true`, `spaVerified: true`, `idType`, and an opaque document reference or a last-four fragment — never the raw ID number, the SPA text, or contact details, per the Actor history rule in `SCHEMA_AUDIT.md`. `forward-for-mailing` requires `READY_FOR_RELEASE` **and** `clock() >= mailDueAt` (else `409`), sets `forwardedForMailingAt`, and moves to `FORWARDED_FOR_MAILING`.

## 9. DTO and projection rules

- Validate with `class-validator`, mirroring `certifications.dto.ts`. Use `FilingAuthorityDto` (already defined there — import it rather than duplicating) for representative and corporate filings, and reject a missing authority with `400`.
- Intake requires `propertyId`, `sourceTdId`, transferee details, `capacity`, `channel`, and the title/conveyance metadata that exists in the schema (`tctNumber`, `tctIssuedAt`, `deedDate`, `ecarNumber`, `rdReleasedAt` and `rdReleaseReference` supplied together or not at all — `rd_release_evidence` enforces the pairing, so validate it and return `400` rather than letting the database reject the insert). `sourceTdId` must belong to the property and be `ACTIVE`, and a legacy TD with `faasRecordId = null` is acceptable.
- Project every `Decimal` to a string in responses; never return a raw `Decimal` or a `bigint`.
- Normalize `tdNumber` and `faasSheetNumber` the way `normalizeCertificationNumber` normalizes certification numbers.

## 10. Tests

**Unit — `src/modules/tax-declarations/*.spec.ts`** (fake transaction client, mirroring `certifications.spec.ts`):
- 60-day clock: timely at day 60, late at day 61, due date pushed past a weekend and past a configured holiday, `rdReleasedAt` honored with a reference and ignored without one, and a compliance return/resubmit not flipping a timely filing to late.
- Hold: a 5,000 sqm+ property, each non-area trigger, and a held case rejected by `evaluate` and by Station 1.
- Compliance loop: return leaves both dates null and logs the deficiency; resubmit from `RETURNED_FOR_COMPLIANCE` works and preserves `submittedAt`; resubmit from `SUBMITTED` is `409`; discard is `409` with no writes; resubmit is not blocked by a stored deadline.
- RPT: unconfigured source → `409`, no status change; synthetic source in a test → advances to `RECORD_AND_RPT_VERIFIED`; a caller-supplied "verified" flag has no effect (the DTO has no such field).
- Payment gate: timely path bypasses `AWAITING_PAYMENT` and never calls `assertRequiredFeeSettledInTx`; late path enforces the ₱2,000; an underpriced or duplicate OP is `409` (payments-level tests); `LAOO_EVALUATOR` verifies the OR and an ARMD clerk gets `403`.
- Station 6 split: `CITY_ASSESSOR` allowed on `final-approve`, `403` on `post`; `COMPUTER_OPERATOR` allowed on `post`, `403` on `final-approve`.
- Posting: legacy source TD with `faasRecordId = null` becomes `SUPERSEDED`; new TD linked by `previousTdId`, `ACTIVE`, `assessmentLevel` derived correctly; `Property.ownerId` updated; double post and stale source TD both `409`; an induced failure inside the transaction leaves no partial writes.
- Mailing: early forwarding `409`; `mailDueAt` extended past a weekend/holiday; success once eligible; release requires claimant ID and SPA when representative.
- Illegal station skips: each station endpoint from the wrong entry status is `409`.
- Penalty order rules: a second order after `OR_VERIFIED` is `409`; a caller-supplied quantity other than `1` or an amount other than `2000.00` is rejected; a timely request is refused an order outright.
- Station 2 immediately after a timely `complete-evaluation`, before any `FaasRecord` exists, is `409`; calling Station 1 twice is `409`; an `EXEMPT` TD without `exemptionProofReference` is `400`.
- Station 6A moves the replacement TD to `APPROVED` with both approval fields and leaves `postedAt`/`previousTdId` null; Station 6B with a still-`DRAFT` replacement TD is `409`; the activated row keeps the Station 6A `approvedById` and `approvedAt`.
- Screening: `verify-rpt` with no `DOCUMENTS_SCREENED` entry is `409`; with a complete entry it proceeds; an entry predating the most recent return-for-compliance is `409`; an item recorded `MISSING` cannot yield a complete decision; `NOT_APPLICABLE` without a reason is rejected; a condo's non-condo photo recorded `NOT_APPLICABLE` with a reason passes.
- A clean filing advances with `documentsCompletedAt` null, while a paid RPT with incomplete screening stays blocked; an uploaded `UPDATED_RPT_PAYMENT` without an RPT result still leaves `verify-rpt` at `409`.
- Visibility: an `APPROVED` unposted TD is absent from ordinary lists, from lookup by id and by `tdNumber`, and from source-TD selection; it is visible when the case worker reads the case by `requestId`; `SUPERSEDED` appears only through the authorized history query.
- The required-document constant matches `standardDocuments` for Service `1.1` in `docs/qc-services.json`.
- `Property.ownerId` is unchanged at intake, evaluation and print, and changes only inside posting — required whichever D1 mapping is approved.
- The release log snapshot contains no raw ID number, SPA text or contact details.

**E2E — `test/service-1-1.e2e-spec.ts`** using `configureApp`, CSRF and security headers active (`Sec-Fetch-Site: same-origin` on valid `POST`s; explicit `cross-site` → `403`; `Origin: https://evil.example` → `403`):
- Full timely happy path: intake → evaluate → verify-rpt (synthetic source) → complete-evaluation → Stations 1–6 (split authority) → ready-for-release → release.
- Full late happy path: intake dated beyond 60 days → ₱2,000 OP → `LAOO_EVALUATOR` OR verification → Stations 1–6 → ready-for-release → 5-day mailing handoff.
- `403` on both Station 6 split routes, on a wrong-division call, and on an ARMD clerk verifying a `1.1` OR.
- Held case `409`, illegal station skip `409`, and a second app instance **without** the synthetic RPT provider returning `409` on `verify-rpt` with the status unchanged.

## 11. Verification and report

After every patch, run and report verbatim exit codes and counts: `npm test`, `npm run test:e2e`, `npm run lint:check`, `npm run typecheck`, `npm run typecheck:ts6`, `npm run build`, `git diff --check`. Report that patch's results, then stop and wait for verification before starting the next patch.

Report: (1) files created/modified with net line counts; (2) the route, permission and division table as implemented; (3) verbatim command results; (4) edge cases and native PostgreSQL assertions the upcoming `H-07`/`B-02` pass must cover — before enabling posting, race intake against source-TD supersession (the property FK does not guarantee `ACTIVE` after lookup) and assert no stale filing commits; also cover the source-TD `count === 1` claim, the double-post transition race, concurrent `1.1` order issuance (the duplicate check must serialize on the request row, because issuance leaves the request in `AWAITING_PAYMENT`), `P2002` on `tdNumber` across two requests, and the mailing-date math under a frozen clock; (5) register rows to add for `1.1`, including that its compliance loop shares the interim notice behavior and that its RPT gate is fail-closed pending ADR-008.

## 12. Revision notes — why these rules differ from the earlier draft

1. `OR_VERIFIER_DIVISIONS.TRANSFER` includes `ARMD` on `main`, so the earlier "ARMD must get `403`" test could not pass without the D2 edit.
2. `PAYMENT_FLOWS.TRANSFER` sets `singleOrderPerRequest: false`, so duplicate-OP rejection cannot be enforced from the domain service without breaching the H-06 seam; hence D3.
3. `assertRequiredFeeSettledInTx` returns `required: null` for `TRANSFER` and throws when no receipt exists, so it neither checks the ₱2,000 nor tolerates a timely filing; hence D3 and the "never call it when timely" rule.
4. `orderIssuedStatus` and `receiptVerifiedStatus` are `null` for `TRANSFER`, so nothing moves a late case out of `AWAITING_PAYMENT` except Station 1; hence D4.
5. The schema has no `newOwnerId`, no transfer-tax-receipt column, and no claimant columns; hence D1 and D5.
6. `assessmentLevel` has no input column and `DocumentOutput` needs a TD parent, and `DRAFT` TDs are explicitly supported; hence D6 and D7.
7. The owner's decisions 5C/6A and the draft ADR-008 rule out a caller-asserted RPT result; hence D8.
8. The owner's decisions 1–3 replaced the deadline-at-return behavior, and PR #13 is merged, so `main` carries the interim notice loop. Mirroring `certifications.service.ts` from `main` gives `1.1` the correct behavior; reintroducing the older pattern would recreate the defect; hence D9.
9. The earlier budget (1,600 lines) was roughly half of what this surface costs: `2.1`, with fewer routes and no station pipeline, is 1,057 production and 1,525 test lines. The single-session override is therefore withdrawn in favour of serial patches inside the governance cap.
10. Second review round: D1 is downgraded from assumed policy to an open owner decision; D3 is tightened to one order per request per `SCHEMA_AUDIT.md` §4; the Station 1 and Station 3 divisions are corrected to `SCHEMA_AUDIT.md` §5, where they were narrower than the accepted audit; `assessmentLevel` moves to Station 4 because the draft row needs it; Station 2 gains the FAAS precondition; `EXEMPT` requires proof as well as reason; and the release log records the verification outcome rather than raw ID or SPA data.
11. Third review round: Station 1 gained the duplicate-`FaasRecord` guard; the `1.1` order guard now keys off `AWAITING_PAYMENT` plus the absence of any order or receipt, keeping lateness out of `PaymentsService`; Station 6A attribution is recovered from the log because `td_approval` forbids it on a draft; `complete-evaluation` no longer depends on `documentsCompletedAt`; and the enforced database constraints are listed so they are not discovered as driver errors.
12. Owner decisions, 2026-12-19: D1 approved as Option A (transferee on the request, ownership moves only at posting) and D9 approved for `1.1`. Station 6A now approves the exact replacement TD rather than relying on a log entry, since `td_posting` permits `APPROVED` without posting. Advancement requires an explicit staff documentary check and no longer infers completeness from a paid RPT, and the `1.1` order guard must serialize on the request row.
13. Screening rules, 2026-12-19: the completeness gate moved from `complete-evaluation` to the exit from screening before `verify-rpt`, because gating `evaluate` would strand the cases staff must return; the checklist is the service's `standardDocuments` plus its form and representative authority, recorded per item by a reviewer rather than attested in bulk; and the `ACTIVE` predicate belongs in one shared TD read path so an `APPROVED` unposted replacement never surfaces as a current record.

## 13. Stop conditions

Stop and report, rather than improvise, if: a required invariant has no column and no derivation; a needed permission or division mapping is absent from the locked matrix; a status pair cannot be expressed in the §6 map; or a test can only pass by editing a locked file.

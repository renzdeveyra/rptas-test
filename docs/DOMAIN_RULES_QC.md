# Quezon City RPTAS Domain Rules (Assessor's Office Scope)

**Reference LGU:** Quezon City — Office of the City Assessor (OCAs)  
**Primary Sources:** OCAs Citizen's Charter 2026 (1st Ed.), RA 12001 & IRR (BLGF MC No. 001.2025), BLGF LGRP RPIS TOR (May 2024), QC Proposed SMV / SP-2556 S-2016, RA 7160 Book II.

---

## 1. System Boundary & Slice 1 Scope

- **In Scope:** Assessor's Office external services (Tax Declarations, Certified True Copies & Certifications, Cancellations, Encumbrance Annotations, Special Routing), internal station workflows, Order of Payment generation, Official Receipt (OR) verification, FAAS/TD/Certification issuance, and immutable audit logging.
- **Out of Scope (External Boundary):** City Treasurer's Office (CTO) RPT billing, delinquency/interest computation, tax amnesty ledger, and public auctions. The Assessor's system integrates with CTO only at two boundary points:
  1. **RPT Payment Verification Gate:** Confirming current/updated RPT payment before approving most requests.
  2. **Fee Settlement Handoff:** Issuing an Order of Payment (OP) and recording/verifying the CTO Official Receipt (OR) number.

### Target Slice 1 End-to-End Scope (Vertical Proof)
Slice 1 proves **both** core tracks end-to-end (Auth/RBAC + Intake + Workflow State Machine + Payment/OP/OR + Document Output + Immutable Audit Log):
1. **Paid Certification Track — Service `2.1` (Certified True Copy of Tax Declaration):** Online/kiosk intake -> ARMD evaluation & RPT check -> OP issued (`PHP 100 x copies`) -> OR verified -> TD printed & pre-approved -> Released.
2. **Tax Declaration Track — Service `1.1` (Transfer of Ownership):** Online/kiosk intake -> Document & RPT check -> Optional late-filing OP/OR (`PHP 2,000` if >60 days) -> Stations 1–6 (Manual FAAS -> EDP Encoding -> LAOO/Section Chief Review -> NOA & TD Printing -> Asst. City Assessor Pre-Approval -> City Assessor Final Approval & Posting) -> ARMD Release (or 5-day mail handoff).

---

## 2. Universal Quezon City Workflow Invariants

1. **Non-Terminal Compliance Loop & 15-Working-Day Discard Rule:**
   - Processing starts only upon complete documentary submission.
   - Incomplete applications transition to `RETURNED_FOR_COMPLIANCE` with deficiency remarks and applicant notification.
   - If the applicant fails to comply within **15 working days** after notification, the request transitions to `DISCARDED_NON_COMPLIANCE`.
2. **Period Computation (EO 292 / RPVARA IRR Sec. 63):**
   - If any statutory or compliance deadline falls on a Saturday, Sunday, or declared holiday, the deadline extends to the next working day.
3. **Mandatory RPT Payment Verification Gate:**
   - Updated/current Real Property Tax payment must be verified (via RPT Payment Query / Verification Module) before approving Services `1.1`, `1.2`, `1.4`, `2.1`, `2.2`, `2.3`, `2.4`, and `2.5`.
4. **Special Routing Escalation (`Service 5`):**
   - Any application involving land area **>= 5,000 sqm**, legal disputes/court orders, overlapping claims, bulk requests, or special cases requires direct City Assessor approval routed through the Administrative Division (Records Section).
   - **Initial Declaration Policy (Service `1.5`):** All new/undeclared titled land applications require City Assessor clearance regardless of land area.
5. **Representative & Corporate Authority (Request-Scoped, Not Person-Scoped):**
   - An individual or broker may represent multiple property owners across different requests. Authorization proof (Notarized SPA / Authorization Letter, or Corporate Board Resolution / Secretary's Certificate + GIS) is bound to the specific `ServiceRequest`, not permanently locked to a person profile.
   - SPA extensions are not permitted unless explicitly stated in the SPA.
6. **6-Station Tax Declaration Pipeline (Services `1.1`–`1.5`):**
   - **Intake/Evaluation:** Document verification, RPT check, transmittal to Station 1 (LAOO / Admin Asst).
   - **Station 1:** Record retrieval, manual FAAS preparation (Data Controller / Tax Mapper / LAOO), plus PIN assignment & GIS tax map plotting (`1.2`, `1.3`, `1.5`).
   - **Station 2:** Encoding and printing of FAAS (EDP Computer Operator).
   - **Station 3:** Review and approval of printed FAAS (LAOO / Section Chief / Asst. Division Head).
   - **Station 4:** Printing of Notice of Assessment (NOA) and Tax Declaration (Data Encoder / Section Chief / Asst. Division Head).
   - **Station 5:** Pre-approval of NOA and TD (Assistant City Assessor for Operations).
   - **Station 6:** Final approval and posting of TD & NOA (City Assessor + Computer Operator).
   - **Releasing & 5-Day Mail Rule:** ARMD Assessment Clerk sorts, notifies applicant via Email/SMS, verifies valid ID/SPA, records recipient signature on original TD, and releases Owner's Copy. Unclaimed Owner's Copies are forwarded to Admin Division (Records Section) for mailing **5 days** after scheduled release.
7. **Cancellation Pipeline (Service `3.0`):**
   - Routes to PAD for ocular inspection (if needed) and **Appraiser's Report Form (ARF)** preparation -> Station 2 encodes ARF and assigns **Notice of Cancellation (NOC)** number -> Station 3/5 review -> Station 6 City Assessor approves NOC -> ARMD/Admin releases NOC.

---

## 3. Payment, Fee & Penalty Rules

1. **Payments Attach to Base `ServiceRequest` (1-to-Many):**
   - Both Certification and Tax Declaration requests can incur fees.
   - A single request may have **multiple** Orders of Payment (e.g., Service `2.5` Property Holdings charges a base `PHP 100` OP upfront and can issue a follow-up OP of `PHP 50` per additional property found during lookup).
2. **Late-Filing Penalty (`Ordinance No. SP-2361, S-2014`):**
   - Filing beyond **60 days** from TCT/CCT issuance (store both `tctIssuedAt` and `deedDate` for auditability) triggers a **`PHP 2,000.00`** late-filing penalty on Services `1.1`, `1.2`, and `1.5` (charged **per TCT** on `1.5`).
3. **Standard Secretary's Fees:**
   - `2.1` CTC of TD: `PHP 100 x number of copies`
   - `2.2` Certified Copy of Tax Map: `PHP 400` flat
   - `2.3` Adjoining Lot Ownership: `PHP 100` flat
   - `2.4` Property Location: `PHP 100` flat
   - `2.5` Property Holdings / No or With Improvement: `PHP 100 x copies` + `PHP 50` per additional property
   - `2.6` Assessment Record Print-Out: `PHP 50 x number of copies`
   - `4.0` Annotation / Lifting of Encumbrances & `5.0` Correspondence: `PHP 100 x copies` (when applicable)
4. **Line Total Integrity:**
   - `PaymentFeeLine` computes `lineTotal = quantity * unitAmount`. Avoid hidden raw-SQL generated columns that drift from Prisma migrations unless explicitly governed by an approved ADR.

---

## 4. Valuation, Assessment & SMV Rules (Slice 2+ Ready)

1. **Core Appraisal Formula (RA 7160 / RPVARA IRR Sec. 4 & 21–22):**
   - `Assessed Value = Market Value x Assessment Level`
   - All real properties (taxable or exempt) must be appraised at prevailing Market Value under PVS; depreciable assets (buildings, machinery) must apply depreciation schedules.
2. **Versioned Street-Level SMV (`QC-PROPOSED-SMV` & `SP-2556 S-2016`):**
   - Land SMV rates are keyed by `smvVersion/ordinanceNo` + `barangay` + `streetLocation` + `subClassCode` (free-form string such as `Ra-3`, `Ra-3.3`, `Ca-2.2`, `Ca-6.1`, `Ia-1`, not a rigid enum).
   - A single street may hold **multiple sub-class rows simultaneously** (e.g., both Residential and Commercial frontage rates) and change classification between General Revision cycles (every 3 years under RPVARA Sec. 42).
3. **Assessment Level Separation (`RefAssessmentLevel`):**
   - Local ordinances set actual assessment levels within RA 7160 Sec. 218 statutory ceilings (e.g., QC `SP-2556` residential land `5%`, commercial/industrial land `14%`, plus tiered FMV brackets for buildings and flat actual-use caps for machinery).
4. **Effectivity & Exemptions (RA 7160 Sec. 206, 221, 234):**
   - Standard assessments/reassessments take effect **January 1 of the succeeding year** (`effectivityYear`, `effectivityQuarter`).
   - Tax exemptions (Government, Religious/Charitable/Educational, Utility Machinery, Cooperatives, Pollution Control) are **not automatic**—Tax Declarations must record `taxability` (`TAXABLE` | `EXEMPT`) plus an exemption category/proof reference.

---

## 5. National RPIS Central Interoperability (BLGF RPIS TOR & RPVARA Sec. 46–48)

Active `TaxDeclaration` / `Property` records must be capable of exporting these **18 mandatory BLGF RPIS Central fields** (either in Slice 1 or via Slice 2 extension tables):
1. `PIN` (Property Identification Number)
2. `Tax Declaration No`
3. `Kind of Property` (Land / Building / Machinery / Other)
4. `Declared Owner(s)` (support co-ownership in Slice 2+)
5. `Declared Owner(s) TIN`
6. `Administrator(s) or Beneficial User(s)`
7. `Administrator(s) or Beneficial User(s) TIN`
8. `OCT/TCT/CLOA/CCT No.`
9. `Location of the Property` (Street, Barangay, District, City)
10. `Boundaries` (N/S/E/W or technical description)
11. `Taxability` (Taxable / Exempt)
12. `Market Value`
13. `Assessed Value`
14. `Area` (Land area / Floor area)
15. `Memoranda` (annotations, encumbrances, cancellation objections)
16. `Approved By` (City Assessor signatory)
17. `Approved Date`
18. `Effectivity Year`

---

## 6. Security, Privacy & Audit Invariants

- **Data Privacy Act (RA 10173 / RPVARA Sec. 46 & 51):** Owner TINs, IDs, and personal contact data require strict RBAC and audit logging.
- **Immutable Audit Trail (`TransactionLog`):** Every status transition, fee issuance, payment confirmation, approval, and document release writes an append-only log row (`actorId`, `actionPerformed`, `fromStatus`, `toStatus`, `remarks`, `formDataSnapshot`).
- **No Destructive Cascades:** Financial (`Payment`, `PaymentFeeLine`), legal (`TaxDeclaration`, `FaasRecord`, `CertificationRecord`), document, and audit (`TransactionLog`) tables must use `onDelete: Restrict`.
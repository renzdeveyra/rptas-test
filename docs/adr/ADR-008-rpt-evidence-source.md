# ADR-008: Resolve RPT payment evidence from its owning system
- **Status:** Proposed
- **Date:** 2026-12-18 | **Author:** Astra (OpenHands), pending human review

## Context
`POST /certifications/:id/verify-record-and-rpt` currently advances a request on a caller-supplied `rptPaymentVerified` boolean plus a free-text `evidenceReference`. `SCHEMA_AUDIT.md` §2 requires the current RPT to be verified "through query with actor/time, not by receipt upload or fee OR alone", and no local table holds RPT payment status. Staff can therefore assert a fact the system never checked.

## Decision
Treat the system that owns RPT collection status as the sole authority. Verification resolves the payment through a read-only query interface keyed by property/PIN and RPT year, and stores the query outcome (paid flag, amount, OR number, queried-at, querying personnel) on the certification record and audit snapshot. Staff attestation is recorded as an attestation, distinct from a verified result, and never by itself advances the request.

## Rejected Alternative
- **Option:** Keep receipt upload plus staff attestation as proof — **Why rejected:** `SCHEMA_AUDIT.md` §2 rules out receipt upload and fee OR as verification; it records who claimed what, not whether the RPT was paid.
- **Option:** Local `rpt_payment` table as the sole authority — **Why rejected:** a row written from staff input is an assertion; it may serve as an evidence cache only if a trusted feed populates it.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** `modules/certifications` verification path, `modules/payments` settlement gate, `CertificationRequest` verification columns, any new evidence table, external credentials in `src/config/env.ts`

## Affected Modules & Schema
- `modules/certifications` (`verifyRecordAndRpt`), `modules/payments` (RPT-vs-fee separation)
- `prisma/schema.prisma`: `CertificationRequest` verification tuple; possibly a new `RptVerification`/evidence model. Schema is locked and needs explicit approval.
- `src/config/env.ts`: source endpoint and credentials, also locked.

## Rollback Plan
- Ship behind a provider toggle: with the interface disabled the endpoint keeps today's attestation-only behaviour and returns `409` rather than claiming verification. Evidence tables are additive only, so rollback is config-off plus a forward migration; no destructive step.

## Verification Proof
- Contract test against a stub of the query interface: paid RPT advances, unpaid RPT returns `409`, and a caller boolean alone cannot reach `RECORD_AND_RPT_VERIFIED`.
- Staging check against the real source for one paid and one unpaid PIN, confirming the stored query result matches the source's answer at that timestamp.

## Open questions (blocking approval)
1. Which system owns current RPT payment status, and does it expose a read-only query interface today?
2. What key does it accept — PIN, TD number, owner, RPT year/quarter — and what counts as "current"?
3. What is the fallback when the interface is unavailable: hold the request, or accept attested evidence with a recorded exception?
4. Who may trigger the query, and must the RPT year match the TD being certified?

## Companion question (representative authority)
The same gap exists for `FilingAuthorityDto`: an upload bound to the case proves where a document was filed, not that it grants authority to file. Resolving that needs its own decision on the source of truth for a notarized SPA, board resolution or secretary certificate plus GIS, and whether an assessor must confirm it before evaluation starts.

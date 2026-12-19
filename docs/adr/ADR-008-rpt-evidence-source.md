# ADR-008: Resolve RPT payment evidence from its owning system
- **Status:** Proposed (draft — not accepted, no runtime change)
- **Date:** 2026-12-18 | **Author:** Astra (OpenHands), pending human review
- **Updated 2026-12-19:** the project owner approved the fail-closed direction for the prototype and left the source and contract open. This ADR is the rule the future integration must satisfy; it does not describe behaviour the current runtime enforces.

## Context
`POST /certifications/:id/verify-record-and-rpt` currently advances a request on a caller-supplied `rptPaymentVerified` boolean plus a free-text `evidenceReference`. `SCHEMA_AUDIT.md` §2 requires the current RPT to be verified "through query with actor/time, not by receipt upload or fee OR alone", and no local table holds RPT payment status. Staff can therefore assert a fact the system never checked.

## Decision
Treat the system that owns RPT collection status as the sole authority. Verification resolves the payment through a read-only query interface and stores the query outcome (paid flag, amount, OR number, queried-at, querying personnel) on the certification record and audit snapshot. Staff attestation is recorded as an attestation, distinct from a verified result, and never by itself advances the request.

The interface is not specified here on purpose. Which system owns the status, whether a read-only query exists, and which property identifier and tax period it accepts are unconfirmed, so this ADR fixes the rule and the trust boundary only. It does not invent an endpoint, a provider, an evidence model, or a field set.

### Approved fail-closed rule
Approved for the prototype on 2026-12-19, pending the source and contract above:

- If the authoritative source is unavailable, disabled, or unconfigured, the case stays unverified and **cannot advance**.
- Staff attestation may be recorded separately and is never treated as verification.
- Synthetic results are for tests or isolated demos only. They must never let a real case advance.
- A manual exception, if the policy owner ever wants one, is a separate decision with its own approval. It is not designed here.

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
- Ship behind a provider toggle whose off state is fail-closed. With the interface disabled, verification is unavailable: the endpoint refuses (`409`) and the case does not advance. Disabling the provider must never restore advancement on attestation, and must never fall back to the caller-supplied boolean — that fallback is exactly the defect this ADR exists to remove.
- Evidence tables are additive only, so rollback is config-off plus a forward migration; no destructive step. Rolling back the toggle does not roll back a recorded verified result, and a recorded attestation never becomes a verified result after the fact.

## Verification Proof
- Contract test against a stub of the query interface: paid RPT advances, unpaid RPT returns `409`, and a caller boolean alone cannot reach `RECORD_AND_RPT_VERIFIED`.
- Staging check against the real source for one paid and one unpaid PIN, confirming the stored query result matches the source's answer at that timestamp.

## Open questions (blocking approval)
To be answered by the system owner before this ADR leaves draft:

1. Which system is the authoritative owner of current RPT payment status?
2. Does that system expose a read-only query interface today, and through what access path?
3. Which property identifier does it accept, and which tax period does it report against?
4. What counts as "current" for a certification — the RPT year of the TD being certified, or another rule?
5. Who may trigger the query, and what does the operator do when the answer disagrees with the papers presented?

## Companion question (representative authority)
The same gap exists for `FilingAuthorityDto`: an upload bound to the case proves where a document was filed, not that it grants authority to file. Resolving that needs its own decision on the source of truth for a notarized SPA, board resolution or secretary certificate plus GIS, and whether an assessor must confirm it before evaluation starts.

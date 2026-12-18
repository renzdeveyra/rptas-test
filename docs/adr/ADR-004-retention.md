# ADR-004: Protect evidence and scope soft deletion to accounts
- **Status:** Proposed
- **Date:** 2026-12-18 | **Author:** Astra

## Context
QC requires immutable snapshots and restricted PII; no purge schedule is specified.
Unconditional login uniqueness conflicts with reuse, while legal references must stay traceable.

## Decision
Propose live-only identifier uniqueness WHERE deleted_at IS NULL; retire accounts without reassigning UUIDs.
Restrict FKs, deny evidence deletion, enforce append-only logs and minimize snapshots. No purge pending legal schedule.

## Rejected Alternative
- **Option:** Cascade removal or soft-delete everything — **Why rejected:** Destroys evidence or hides legal records and allows ambiguous reference reuse.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** Identity, financial and legal retention

## Affected Modules & Schema
- `modules/identity`, `modules/payments`, `modules/records`, `modules/audit`, `prisma/schema.prisma` (UserAccount, Payment, DocumentUpload, DocumentOutput, TaxDeclaration, TransactionLog)
## Rollback Plan
- Block identifier reuse, reconcile duplicates, add full uniqueness before dropping partial index; preserve historical evidence and actor links.
## Verification Proof
- After approval test duplicate live login rejection, new subject after retirement, retained actor FK and denied log UPDATE, DELETE and TRUNCATE.

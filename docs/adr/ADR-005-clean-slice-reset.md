# ADR-005: Baseline only the two approved QC services
- **Status:** Accepted
- **Date:** 2026-12-18 | **Author:** Astra

## Context
Option B assumes an empty isolated target. The draft couples OPs to certifications and cascades protected records.
Changing these FKs, legal numbers and workflow discriminators breaks the old model.

## Decision
Only after sign-off and empty-target proof, promote the candidate in a serial baseline with reviewed SQL checks; never rewrite applied history.
Use request-owned OPs, transactional Decimal lines and unique QC TD, OP and OR numbers. Freeze approved TD evidence at posting.

## Rejected Alternative
- **Option:** Apply a destructive reset to any existing database — **Why rejected:** Even an apparently empty shared environment can have dependent history.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** Entire initial PostgreSQL schema and issuance workflow

## Affected Modules & Schema
- `modules/intake`, `modules/payments`, `modules/records`, `modules/audit`, `prisma/schema.prisma` (ServiceRequest, Payment, PaymentFeeLine, FaasRecord, TaxDeclaration)
## Rollback Plan
- Withdraw unapplied proposal. If shared, halt reset: expand nullable links, dual-write, backfill, validate, switch reads, then separately contract.
## Verification Proof
- Post-sign-off only: replay on fresh PostgreSQL, check two OPs per case, late and timely transfers, duplicate numbers, incorrect totals and restricted deletes.

# ADR-001: Scope cases to QC and the verified filer
- **Status:** Accepted
- **Date:** 2026-12-18 | **Author:** Astra

## Context
QC is the only specified office. Divisions share cases and are not separate tenants.
A representative can serve multiple owners without obtaining access to their other cases.

## Decision
Use one QC-only database. Scope citizen reads via the filing profile; kiosk assistance does not transfer ownership.
Bind one subject and principal per standard request; store authority uploads there. Keep declared and current owner distinct.

## Rejected Alternative
- **Option:** Permanent profile-to-owner access — **Why rejected:** Leads to cross-case disclosure and conflates filers with owners.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** Case access, property history and documents

## Affected Modules & Schema
- `modules/identity`, `modules/intake`, `modules/records`, `prisma/schema.prisma` (CitizenProfile, Requestor, ServiceRequest, Property, TaxDeclaration)
## Rollback Plan
- Before sharing, add nullable office keys, backfill QC, dual-scope reads and writes, validate composite FKs, then enforce and cut over.
## Verification Proof
- File for two owners with one profile; deny an unrelated case, mismatched proof, unlinked kiosk read and cross-case output.

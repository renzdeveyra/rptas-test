# ADR-003: Authorize JWT subjects against live QC roles
- **Status:** Proposed
- **Date:** 2026-12-18 | **Author:** Astra

## Context
Citizen and staff actions require distinct profiles and traceable actors.
The QC matrix separates permissions, divisions and stations; a station alone is not a grant.

## Decision
Use local UserAccount credentials and signed JWT sub = account UUID; require exactly one matching profile and matrix role.
Check signature, allowed algorithm, issuer, audience, expiry, active account, ownership, service, division, station and live permission; deny by default.

## Rejected Alternative
- **Option:** Trust embedded role claims or editable JSON grants — **Why rejected:** Stale permissions and out-of-division approvals bypass matrix controls.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** All authenticated reads and actions

## Affected Modules & Schema
- `modules/identity`, `modules/intake`, `modules/records`, `prisma/schema.prisma` (UserAccount, Role, Personnel, CitizenProfile, TransactionLog)
## Rollback Plan
- Disable issuance, invalidate outstanding tokens, map subjects to the approved replacement and reauthenticate before enabling writes.
## Verification Proof
- Reject expired tokens, disabled accounts, stale grants, mismatched profiles, citizen log reads and operator final approval. Verify ARMD clerk split.

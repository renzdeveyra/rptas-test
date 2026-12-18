# ADR-002: Use UUIDs for all entity keys
- **Status:** Accepted
- **Date:** 2026-12-18 | **Author:** Astra

## Context
The draft mixes UUID principals and BigInt records. Native JSON serialization of BigInt fails in NestJS.
Key types propagate to every FK, JWT subject, audit snapshot and public identifier.

## Decision
Use PostgreSQL UUIDs mapped to Prisma String for entity and foreign keys; share subtype IDs and compose fee-line keys.
Keep business numbers separate. Serialize any non-key BigInt (file size) as an explicit decimal string, never Number.

## Rejected Alternative
- **Option:** Mixed UUID/BigInt keys with NestJS string serializers — **Why rejected:** Smaller indexes but every boundary risks conversion omissions or precision loss.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** All relations, tokens, JSON contracts

## Affected Modules & Schema
- `modules/identity`, `modules/intake`, `modules/payments`, `modules/records`, `prisma/schema.prisma` (all entity IDs and FKs)
## Rollback Plan
- Add parallel numeric keys and FKs, backfill a bijection, dual-write and verify joins; preserve public UUIDs before switching internal reads.
## Verification Proof
- Round-trip UUID subjects and nested fee keys through JSON; confirm 9007199254740993 bytes survives as a string.

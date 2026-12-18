# ADR-006: Move the runtime to ESM and adopt Vitest
- **Status:** Accepted
- **Date:** 2026-12-18 | **Author:** Astra

## Context
NestJS 12 packages are ESM-only, so the CJS build cannot load them. Jest needed
`--experimental-vm-modules` for ESM and pinned ts-jest as a second transpiler beside `nest build`.

## Decision
Emit native ESM (`type: module`, NodeNext, `.js` specifiers, Prisma `moduleFormat = "esm"`); replace Jest with Vitest in separate unit, e2e and integration configs.
PrismaModule is no longer `@Global` and Prisma connects lazily, so boot and tests need no live database.

## Rejected Alternative
- **Option:** Stay on CJS and pin NestJS 11 — **Why rejected:** Forgoes the security headers and Fetch-Metadata CSRF that motivated the upgrade.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** Every import specifier, build output layout, `start:prod`, and every module's DI wiring

## Affected Modules & Schema
- `src/**`, `test/**`, `prisma/seed.ts`, `package.json`, `tsconfig*.json`; `prisma/schema.prisma` generator `moduleFormat` only, no model change
## Rollback Plan
- Drop `type: module`, restore `module: commonjs`, strip `.js` specifiers, set `moduleFormat = "cjs"`, regenerate the client, restore the Jest config and deps, re-add `@Global()` to PrismaModule. No schema, database or API contract change, so no expand-and-contract.
## Verification Proof
- CI run 50252727270 green: lint, typecheck TS 7 and TS 6, build, 8 unit, 1 e2e, 3 integration against Postgres 17. `node dist/main` serves `GET /`; a fresh clone with no `.env` installs and builds.

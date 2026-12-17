---
name: playbook-a-schema
description: "Audit and design Prisma schemas, migrations, and data models while stripping admin-UI coupling. Use when touching schema.prisma, Prisma migrations, indexes, foreign keys, soft deletes, or Step 0 schema audits."
---

# Playbook A: Domain Schema vs. Admin-UI Coupling (Prisma-Specific)

### 1. Draft `schema.prisma` Audit Checklist (Admin-Shaped Model Detox)
Run every existing model in the initial draft through these checks before locking Slice 1:
- **Entity vs. Screen Separation:** Verify each table represents a real domain entity or immutable domain event—NOT an admin form tab, modal payload, or dashboard summary view. Split mixed tables (e.g., an admin "ApplicationForm" table holding user profile + billing + approval notes) into cohesive domain aggregates.
- **Ownership & Tenant Boundaries:** Every domain record MUST have an explicit owner or tenant foreign key (e.g., `organizationId` or `ownerId`) if multi-tenant or multi-actor isolation applies. Never assume "only internal staff see this table" will hold permanently.
- **State Transitions vs. Boolean Flag Soup:** Replace mutually dependent admin checkboxes (`isSubmitted`, `isReviewed`, `isApproved`, `isRejected`, `isArchived`) with an explicit `status` enum plus timestamped transition records or an append-only status history table.
- **Auditability & Soft-Delete Discipline:**
  - Every mutable core table MUST include `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt`.
  - Admin-mutated or regulated tables MUST track actor attribution (`createdById`, `updatedById`) or write to an append-only `AuditLog` table.
  - Apply `deletedAt DateTime?` ONLY where business/legal retention requires soft deletes; document how unique constraints interact with soft deletes (use partial unique indexes via raw SQL in Prisma migrations where `deleted_at IS NULL` so deleted rows do not permanently block re-creation).
- **Indexing Strategy:** Add explicit `@@index` on every foreign key used in joins/filters and composite indexes matching actual access patterns (e.g., `@@index([organizationId, status, createdAt])`).
- **Slice 1 Scope Lock:** Keep ONLY tables required for Slice 1 in `schema.prisma`. Move all unexercised future tables to `SCHEMA_BACKLOG.prisma`.

### 2. Safe Migration Rules
- **Expand-and-Contract Only:** For live/shared schemas, never rename or drop columns in a single migration. Step 1: add new nullable column/table. Step 2: deploy dual-write/backfill. Step 3: switch reads and enforce `NOT NULL`. Step 4: drop old column in a later migration.
- **Separate Migration PRs from App Logic:** Schema migrations MUST merge in a dedicated serial PR (or isolated verified step) before application code relying on them is built.
- **Immutability of Applied Migrations:** Never edit an already-committed migration SQL file. Always generate a forward corrective migration.
- **Local vs. Repo Commands:** Ban `prisma db push` in CI, staging, or production workflows; always use `prisma migrate dev` (local generation) and `prisma migrate deploy` (environments).

### 3. Prisma-Specific Pitfalls (Mandatory Bans)
- **Banned:** 1:1 mirroring of admin UI forms into wide 40-column nullable tables.
- **Banned:** Foreign key fields without `@@index([...])` (PostgreSQL does NOT auto-index foreign keys).
- **Banned:** Unbounded nested `include: { a: { include: { b: true } } }` trees—require explicit `select` or capped depth with `take`.
- **Banned:** Implicit or accidental `onDelete: Cascade` on core financial, legal, or audit entities (default to `Restrict` or explicit domain archival workflows).
- **Banned:** Mixing heavy read-model aggregations/dashboard counts inside transactional write paths.

# PLAYBOOKS.md

**Loader Rule for 6.3 Astra:** Do NOT load this entire file into every sub-agent. Match the task's touched files/keywords against each card's `[TRIGGER: ...]` tag (or load the corresponding `.agents/skills/playbook-*/SKILL.md`) and inject ONLY the matching card(s) into the Writer and Verifier prompts.

---

## Playbook A: Domain Schema vs. Admin-UI Coupling (Prisma-Specific)
`[TRIGGER: schema.prisma, migrations, data modeling]`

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

---

## Playbook B: Public & Internal API Contracts
`[TRIGGER: endpoints, DTOs, schemas, webhooks]`

### 1. Boundary DTO & Validation Discipline
- **No Raw Prisma Leaks:** Endpoints and exported module functions MUST NEVER return raw Prisma model instances. Map every response through an explicit serializer/DTO function whitelisting exact fields.
- **Strict Ingress Validation:** Validate `params`, `query`, and `body` at the route/controller boundary using a runtime schema validator (e.g., Zod). Configure write-body schemas in `.strict()` mode to reject unexpected keys.
- **Canonical Types:** Serialize money as integer minor units (e.g., `amountCents: number`) or fixed-precision decimal strings—never IEEE 754 floats. Serialize dates exclusively as ISO-8601 UTC strings.

### 2. Standard Error Envelope
Every non-2xx response MUST conform to one consistent envelope; never expose stack traces, SQL snippets, or raw Prisma error codes (`P2002`, `P2025`):
```json
{
  "error": {
    "code": "RESOURCE_CONFLICT",
    "message": "Human-readable safe summary.",
    "details": [{ "field": "email", "issue": "Already registered" }],
    "requestId": "req_01J..."
  }
}
```
- Map Prisma known errors explicitly at the boundary (`P2002` -> `409 RESOURCE_CONFLICT`, `P2025` -> `404 NOT_FOUND`, `P2003` -> `400 INVALID_REFERENCE`).

### 3. Pagination & Versioning Contract
- **Pagination:** Every list endpoint MUST require or default a bounded `limit` (default `25`, hard max `100`). Prefer cursor pagination (`cursor`, `limit`) for tables expected to grow past 10k rows; always enforce a deterministic tie-breaker sort (`ORDER BY createdAt DESC, id DESC`).
- **Versioning:** Prefix external HTTP APIs with `/api/v1/...`. Additive optional response fields are non-breaking; renaming, removing, narrowing types, or changing error codes are breaking changes requiring an ADR (`docs/ADR_GATES.md`).

### 4. Hyrum's Law Containment Across Sub-Agents
- Freeze module contract files (`contracts/*.ts`) before parallel sub-agents consume them.
- Never overload one field with two meanings (e.g., `metadata: Json` acting as an undocumented schema between modules).
- Document exact nullability (`null` vs. omitted key) and sort order in contract tests so consumers cannot depend on accidental runtime quirks.

---

## Playbook C: Reliability, Idempotency & Transactions
`[TRIGGER: mutations, jobs, external APIs, payments, multi-step writes]`

### 1. Transactions vs. Async Outbox
- **Use `prisma.$transaction` when:** Multiple database writes in the same primary database must commit or roll back atomically (e.g., creating an order + reserving stock + writing an audit log).
- **Hard Rule — Zero External I/O Inside Transactions:** NEVER invoke third-party HTTP APIs, email senders, payment gateways, or file uploads inside an open DB transaction.
- **Use Transactional Outbox / Background Jobs when:** A DB commit must trigger an external side effect (webhook delivery, payment capture, notification). Write the domain change AND an `OutboxEvent` row in one DB transaction; process the outbox asynchronously with an idempotent worker.

### 2. Idempotency Rules
- Every externally triggered mutation that creates resources, charges money, changes state, or processes webhooks MUST accept and enforce an `Idempotency-Key` (or provider event ID).
- Store `{ key, actorScope, requestHash, responseStatus, responseBody, expiresAt }` with a unique index on `(actorScope, key)`.
- `IF` the same key arrives with the same `requestHash` `THEN` return the stored response without re-executing side effects.
- `IF` the same key arrives with a different `requestHash` `THEN` fail fast with `422 IDEMPOTENCY_KEY_REUSE_MISMATCH`.

### 3. Timeouts, Retries & Concurrency
- **Explicit Timeouts:** Every outbound HTTP/SDK call MUST set an explicit timeout (default 5–10s for sync user requests) and a hard DB transaction timeout.
- **Retry Discipline:** Retry ONLY transient failures (network timeouts, HTTP `429`/`502`/`503`/`504`) using bounded exponential backoff with jitter (max 3 attempts). **NEVER** retry non-idempotent POST/mutation calls unless an idempotency key is enforced downstream.
- **Concurrency Control:**
  - **Default — Optimistic Concurrency:** Add `version Int @default(1)` on contended records; execute `updateMany({ where: { id, version }, data: { ..., version: { increment: 1 } } })`. If `count === 0`, return `409 CONCURRENT_MODIFICATION`.
  - **Pessimistic Row Locking:** Use `SELECT ... FOR UPDATE` inside a short `$transaction` ONLY for high-contention financial balances, inventory decrements, or quota allocations where optimistic retry storms are unacceptable.

---

## Playbook D: Consistency, State Machines & Auth Boundaries
`[TRIGGER: status fields, approvals, RBAC, permissions, concurrency]`

### 1. Explicit State Machines (No Arbitrary Status Writes)
- Ban generic `PATCH /resource { status: "APPROVED" }` endpoints that blindly overwrite `status` columns.
- Define an explicit transition map per stateful entity in code:
```ts
export const ALLOWED_TRANSITIONS = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['ARCHIVED'],
  REJECTED: ['DRAFT'],
  CANCELLED: [],
  ARCHIVED: [],
} as const;
```
- Enforce transitions atomically at the DB level (`where: { id, status: expectedCurrentStatus }`) so concurrent admin approvals cannot double-transition a record.
- Expose intent-based operations (`approveOrder`, `rejectOrder`) rather than raw field mutations.

### 2. Server-Side Authorization Enforcement
- **Deny by Default:** Every service operation and route handler MUST explicitly invoke a server-side policy check (`assertAuthorized(actor, action, resource)`).
- **Zero UI Trust:** Never assume a route is safe because only an admin screen links to it, and never trust client-supplied `role`, `userId`, or `organizationId` for access control—derive identity exclusively from verified session/token claims.
- **Resource-Scoped Checks:** Check both **role/capability** ("can actor approve?") AND **ownership/tenant scope** ("does resource belong to actor's tenant/department?").
- **Verification Requirement:** Every protected endpoint MUST have automated tests proving: `401` when unauthenticated, `403` when wrong role, and `403`/`404` when accessing another tenant's resource.

### 3. Sensitive Action Audit Logs & Consistency Defaults
- **Audit Trail:** Any admin override, role/permission grant, approval/rejection, financial adjustment, or record deletion MUST insert an append-only `AuditLog` record inside the **same DB transaction** containing: `actorId`, `action`, `targetType`, `targetId`, `reason`, `beforeSnapshot`/`afterSnapshot` (redacted of secrets/PII where required), `requestId`, and `createdAt`.
- **Consistency Default:** Strong consistency (read-after-write from primary DB) for all auth decisions, state transitions, balances, and admin mutations. Eventual consistency is allowed ONLY for search indexes, analytics rollups, and non-authoritative read caches.

---

## Playbook E: Structural Performance & Query Hygiene
`[TRIGGER: queries, reports, exports, list views, batch jobs]`

### 1. N+1 & Loop Query Elimination
- **Hard Ban:** Executing any Prisma query (`findUnique`, `findFirst`, `findMany`, `update`, `count`) inside a `for`, `while`, or `.map()` loop.
- **Required Pattern:** Collect IDs first and batch with `where: { id: { in: ids } }` (chunked in batches of 500–1,000 for large sets) or use a bounded relational `select` query.

### 2. Pagination & Projection (`select`) Discipline
- **No Unbounded Reads:** Every `findMany()` MUST specify a `take` cap (or be inside a verified paginated cursor loop). Unbounded `findMany()` is an automatic Verifier rejection.
- **Explicit Projections:** List views and tables MUST use explicit `select: { ... }` pulling only displayed columns. Never select large `Json`, `Bytes`, or long `Text` payload blobs in collection endpoints.
- **Count Hygiene:** Avoid running expensive `COUNT(*)` over multi-million-row filtered tables on every paginated scroll; prefer `take: limit + 1` to compute `hasNextPage` unless exact total count is explicitly required by the spec.

### 3. Reports, Exports & Index Verification
- **Async Threshold for Heavy Work:** Any export, CSV generation, or multi-table report expected to scan more than 5,000 rows or run longer than 2 seconds MUST execute in a background job writing to object storage with a polled/notified download link—never block an HTTP request thread.
- **Index Verification Gate:** For every new non-trivial `findMany` or report query, verify that leading `WHERE` filters and `ORDER BY` columns align with an existing `@@index`. For complex joins or filtered reports, require `EXPLAIN (ANALYZE, BUFFERS)` verification confirming zero unintended full sequential scans on growing tables.

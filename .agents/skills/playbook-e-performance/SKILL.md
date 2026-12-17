---
name: playbook-e-performance
description: "Prevent N+1 queries, unbounded findMany reads, oversized list projections, blocking exports, and unindexed filters. Use for list views, search queries, reports, CSV exports, or batch jobs."
---

# Playbook E: Structural Performance & Query Hygiene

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

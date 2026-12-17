---
name: playbook-c-reliability
description: "Enforce transaction boundaries, transactional outbox, idempotency keys, timeouts, retries, and optimistic/pessimistic concurrency. Use for mutations, multi-step DB writes, jobs, external APIs, or payments."
---

# Playbook C: Reliability, Idempotency & Transactions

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

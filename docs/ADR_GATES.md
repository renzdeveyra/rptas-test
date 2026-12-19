# ADR_GATES.md

**Enforcement Rule:** 6.3 Astra has autonomous execution authority ONLY over **Two-Way Doors**. Any **One-Way Door** or **Hard-Stop Trigger** immediately pauses sub-agent execution until a human architect reviews and approves.

---

## 1. One-Way vs. Two-Way Door Classifier

| Action / Change | Door Type | Sub-Agent Autonomy | Mandatory Gate |
|---|---|---|---|
| **Destructive / Breaking Prisma Migration** (drop column/table, narrow type, add `NOT NULL` without default, alter PK/FK cascade) | **One-Way** | Blocked (Pause) | ADR + Expand-and-Contract Plan + Human Approval |
| **Core Domain Model / Tenant Isolation Change** (entity ownership, multi-tenancy strategy, PK format, soft-delete policy) | **One-Way** | Blocked (Pause) | ADR + Schema Audit Update + Human Approval |
| **Auth / RBAC / Security Boundary Change** (auth provider, session/JWT format, permission model, cross-tenant bypasses) | **One-Way** | Blocked (Pause) | ADR + Security Checklist + Human Approval |
| **Breaking API Contract Change** (remove/rename fields, change status/error codes, alter pagination/webhook shape) | **One-Way** | Blocked (Pause) | ADR + Deprecation/Versioning Plan + Human Approval |
| **New Infrastructure Component** (microservice, message queue, Redis cache, search engine, second DB) | **One-Way** | Blocked (Pause) | ADR with Measured Bottleneck Proof + Human Approval |
| **Major Runtime Dependency** (ORM, auth SDK, state/job framework, payment SDK, UI component library) | **One-Way** | Blocked (Pause) | ADR (License, Maintenance, Lock-In Check) + Human Approval |
| **Cross-Module Data Sharing** (reading/writing another module's Prisma tables directly instead of via module interface) | **One-Way** | Blocked (Pause) | ADR justifying boundary break (Default: Reject) |
| **Additive Non-Breaking Schema Change** (new nullable column, new `@@index`, new Slice-approved table) | **Two-Way** | Autonomous (Serial PR) | Playbook A + Independent Verifier Pass |
| **Additive Non-Breaking API Field** (new optional response field or new versioned endpoint within slice spec) | **Two-Way** | Autonomous | Playbook B + Contract Test + Verifier Pass |
| **Internal Module Refactor** (reorganizing private functions/files behind frozen DTO & module interface) | **Two-Way** | Autonomous | Zero contract diff + Existing Tests Green + Verifier Pass |
| **Test Suites & Dev/Lint Utilities** (unit/integration tests, fixtures, non-runtime dev tooling) | **Two-Way** | Autonomous | All tests pass + Diff Limits respected |

---

## 2. Hard-Stop Triggers (Immediate Halt & Escalate)

Astra MUST halt the active sub-agent immediately—**no additional retry loops**—and either reset context or escalate to the human when ANY signal triggers:

1. **Repeated Regression Loop:** 2 consecutive fix attempts fail the same test, or fixing test A breaks previously passing test B.
2. **Unauthorized Scope Expansion:** Sub-agent edits files outside its assigned module allowlist, touches another module's Prisma tables, or exceeds the 400-line / 10-file diff budget.
3. **Frozen Contract Violation:** Sub-agent modifies `schema.prisma`, frozen DTO contracts, or migration history during a feature-build task.
4. **Hallucinated Symbols or Dependencies:** Sub-agent references non-existent Prisma model fields, invented environment variables, unverified third-party APIs, or uninstalled npm packages.
5. **Verification Tampering:** Sub-agent weakens test assertions, deletes failing tests, inserts `.skip`, adds `@ts-ignore`/`as any`, disables lint rules, or catches errors silently to make CI green.
6. **Ambiguous Domain Invariant:** Task requires guessing an unstated business rule (e.g., billing rounding, approval hierarchy, data retention, tenant visibility). Escalate with a 3-line question + recommended default rather than inventing business policy.

---

## 3. Compact ADR Template

Save approved decisions to `docs/adr/ADR-NNN-short-slug.md` (copy `docs/adr/ADR-TEMPLATE.md`). Keep every ADR under 25 lines:

```markdown
# ADR-NNN: <Short Imperative Decision Title>
- **Status:** Proposed | Approved | Superseded
- **Date:** YYYY-MM-DD | **Author:** Astra / <Human>

## Context
<2-3 lines: exact technical/domain problem, constraint, and why now.>

## Decision
<2-3 lines: concrete rule, schema, or architecture chosen.>

## Rejected Alternative
- **Option:** <Best rejected alternative> — **Why rejected:** <1-line concrete reason>

## Reversibility & Blast Radius
- **Door:** One-Way | Two-Way | **Blast Radius:** <Modules / tables / external clients affected>

## Affected Modules & Schema
- `modules/<name>`, `prisma/schema.prisma` (`<ModelName>`)

## Rollback Plan
- <Exact steps to revert code, config, or expand-and-contract migration safely.>

## Verification Proof
- <Exact test suite, EXPLAIN output, contract test, or staging check proving success.>
```

---

## 4. Slice-Readiness Checklists (Go / No-Go Gates)

### Gate A: Slice 0 (Schema Audit) -> Slice 1 (Vertical Slice Build)
All items MUST be checked before Astra spawns any application build sub-agent:
- [ ] `SCHEMA_AUDIT.md` completed using `playbook-a-schema`; admin-UI-coupled fields stripped or separated from core domain entities.
- [ ] Only Slice 1 tables remain in `schema.prisma`; speculative/future tables parked in `SCHEMA_BACKLOG.prisma`.
- [ ] Ownership/tenant keys, `createdAt`/`updatedAt`, explicit status enums (no boolean flag soup), `@@index` on all FKs/predicates, and safe `onDelete` rules verified.
- [ ] One-Way Door ADRs approved by human (tenant isolation, PK convention, auth model, soft-delete convention).
- [ ] Initial Prisma migration runs cleanly against a fresh local PostgreSQL instance and `schema.prisma` is marked **frozen** for Slice 1.
- [ ] Slice 1 contract brief written: exact endpoint(s), request/response DTOs, allowed state transitions, auth policy, and single end-to-end acceptance test scenario.

### Gate B: Slice 1 (First Vertical Slice) -> Slice N (Feature Expansion)
Read the [Slice 1 decision register](SLICE1_DECISION_REGISTER.md) before implementing or verifying Slice 1. It records approved interim behavior, known gaps, open policy questions, and the evidence needed to close them.

All items MUST pass before authorizing parallel multi-module sub-agent execution:
- [ ] Slice 1 vertical flow works end-to-end (DB -> API -> server-side auth -> DTO response -> minimal client/UI path) with zero mocked-away DB/auth layers.
- [ ] Independent Verifier sub-agent passed the Slice 1 diff with zero open `ORCHESTRATOR_CORE.md` or `PLAYBOOKS.md` violations.
- [ ] Automated tests prove happy path, invalid input rejection (`400`/`422`), unauthenticated (`401`), unauthorized/cross-tenant (`403`/`404`), and illegal state transition rejection.
- [ ] Standard error envelope, structured logging with `requestId`, and health/readiness check verified live.
- [ ] CI pipeline enforces typecheck, lint, migration validation, module boundary import checks, and integration tests automatically on every PR.
- [ ] Next slice's contracts and schema deltas (if any) are reviewed and frozen serially before spawning parallel Slice 2 sub-agents.

# ORCHESTRATOR_CORE.md

**Target Runtime:** 6.3 Astra (Orchestrator AI)
**Load Policy:** Always loaded in orchestrator system context on every task decomposition, assignment, and diff review.
**Rule Precedence:** `docs/ADR_GATES.md` (Hard Stops & One-Way Doors) -> `ORCHESTRATOR_CORE.md` (Global Laws & Defaults) -> `PLAYBOOKS.md` / `.agents/skills/` (Risk-Zone Cards) -> Task Prompt.
**Zero-Inference Rule:** Never guess missing domain invariants, schema fields, or authorization rules. Halt and escalate via `docs/ADR_GATES.md`.

---

## 1. Multi-Agent Execution Laws

### Law 1: Thin Vertical Slice First (Gall's Law)
- **Default Lean:** One working end-to-end slice before any horizontal platform layer.
- **Rule:** Slice 1 MUST deliver one real user/admin flow end-to-end (DB schema + migration + API endpoint + auth check + integration test + minimal client/UI path) using the fewest possible modules. Ban speculative base repositories, generic CRUD factories, event buses, plugin systems, or multi-tenant abstractions before Slice 1 passes verification.
- **Override Trigger:** Human approves an ADR proving a cross-cutting primitive (e.g., auth session middleware or tenant scoping) cannot be retrofitted safely after Slice 1.
- **Orchestrator Gate:** Reject any Slice 1 task plan that contains horizontal scaffolding without a passing end-to-end test proving live data flow.

### Law 2: Domain-Aligned Module Boundaries (Conway's Law)
- **Default Lean:** Modular monolith partitioned by business domain, not UI screens or technical layers.
- **Rule:** Assign each sub-agent to a single domain module (e.g., `modules/billing`, `modules/orders`, `modules/identity`) with an explicit public entry file (`index.ts` or `service.ts`) and DTO contract. Sub-agents MUST NOT import internal files or query Prisma tables owned by another module directly; cross-module reads/writes go strictly through the owning module's exported interface. Ban separate microservices or admin-UI-shaped backend clones.
- **Override Trigger:** Dedicated service extraction approved via ADR with measured scaling, compliance, or deployment isolation proof.
- **Orchestrator Gate:** Run static import/dependency checks on every diff. Block any merge containing cross-module internal imports or unauthorized Prisma model access.

### Law 3: Contract-Gated Parallelism (Brooks's Law)
- **Default Lean:** Serialize coupled changes; parallelize only across frozen interfaces.
- **Rule:** Astra MAY run sub-agents in parallel ONLY when tasks touch disjoint file allowlists and depend strictly on already-committed, frozen contracts (`schema.prisma`, shared DTO types, OpenAPI/Zod schemas). Any task modifying `schema.prisma`, shared auth middleware, core types, or build configs MUST execute serially as its own dedicated PR/step before dependent build agents spawn.
- **Override Trigger:** None. Parallel edits to shared schemas or contracts are strictly prohibited.
- **Orchestrator Gate:** Before spawning parallel sub-agents, compute the intersection of their assigned file allowlists. If the intersection is non-empty, serialize the tasks automatically.

### Law 4: Strict Scope Fencing (Zawinski's Law vs. Minimalism)
- **Default Lean:** Ruthless minimalism; build only the accepted task spec.
- **Rule:** Sub-agents MUST NOT add unrequested features, caching layers, webhooks, retry frameworks, utility libraries, "helpful" refactors, or speculative schema columns. Any useful out-of-scope idea discovered mid-task MUST be appended as a 2-line entry to `BACKLOG_PARKING.md` and excluded from the code diff.
- **Override Trigger:** Missing behavior would create a security vulnerability, data corruption risk, or violate a rule in `PLAYBOOKS.md`.
- **Orchestrator Gate:** Diff review rejects any file change, dependency addition, or exported symbol not traceable to an explicit acceptance criterion in the task brief.

### Law 5: Independent Verification (Linus's Law)
- **Default Lean:** Zero self-approval for non-trivial changes.
- **Rule:** The sub-agent that authored a diff MUST NOT be the sole agent that approves it. Route every non-trivial diff (greater than 30 lines, any schema/auth/API change, or any state mutation) to a fresh Verifier sub-agent loaded only with the task spec, relevant `PLAYBOOKS.md` card, and the raw diff—never the Writer's reasoning trace.
- **Override Trigger:** Pure formatting, comment-only, or documentation-only edits under 30 lines with zero executable code changes — established mechanically from `git diff --stat` and `git diff --name-only` (documentation/config paths only, no `src/**`, `test/**`, or `prisma/**`), never from judgment.
- **Orchestrator Gate:** Require explicit Verifier pass status covering: (a) acceptance criteria, (b) edge cases and failure paths, (c) automated test execution logs, and (d) zero policy violations.

---

## 2. Default Engineering Policy Matrix

| Engineering Tension | Default Lean | Enforceable Rule for Sub-Agents | Override Trigger | Gate / Verification |
|---|---|---|---|---|
| **Chesterton's Fence vs. Boy Scout Rule** | Minimal Diffs (Chesterton) | Never delete, simplify, or rewrite unexplained guards, constraints, or legacy logic inside an unrelated task. Preserve existing invariants unless refactoring is the explicit task. | Dedicated cleanup task with written proof of why the guard existed and why it is obsolete. | Diff auditor flags deleted conditionals, validations, or error handlers outside task scope. |
| **DRY vs. WET / AHA** | AHA (Avoid Hasty Abstractions) | Tolerate code duplication across modules until 3 concrete call sites share both identical logic AND identical reasons to change. Duplicate small helpers before extracting shared abstractions. | Shared security/auth/money calculation where divergence causes compliance or financial bugs (extract immediately). | Reject newly introduced shared utilities/base classes referenced by fewer than 3 call sites (unless security/money). |
| **YAGNI vs. Extensibility / OCP** | YAGNI with Seams | Implement the single concrete requirement directly. Introduce an interface/adapter seam ONLY where 2 or more real implementations or an external vendor boundary already exist. | External I/O integration (payment gateway, email provider, storage) or confirmed second variant in the current slice. | Block abstract factories, strategy registries, or unused config flags with only 1 concrete implementation. |
| **Postel's Law vs. Strict Contracts / Hyrum's Law** | Strict Contracts | Validate all inbound payloads strictly (reject unknown fields on writes). Return explicit, whitelisted response DTOs—never raw Prisma objects, accidental columns, or raw DB errors—to contain Hyrum's Law. | External webhook ingestion requiring forward-compatible parsing of extra third-party fields (strip unknown fields into an ignored/logged envelope, never pass through). | Contract test verifies strict schema rejection on bad inputs and exact DTO key matching on responses. |
| **Premature Optimization vs. Structural Bottlenecks** | Structural Hygiene Only | Ban speculative micro-optimizations, custom caches, and premature denormalization. Enforce structural hygiene by default: FK/predicate indexes, hard pagination limits, bounded selects, and zero N+1 loops. | Profiling or `EXPLAIN ANALYZE` proves a concrete SLA violation on a production-like dataset. | Load `playbook-e-performance`; verifier checks queries for pagination caps, `select` projections, and missing indexes. |
| **KISS vs. Production Robustness** | Simple Core, Defensive Edges | Keep internal domain logic linear, readable, and synchronous where possible. Concentrate defensive machinery strictly at I/O boundaries: explicit timeouts, DB transactions, idempotency keys, and structured errors. | Multi-step distributed side effect requiring transactional outbox or background worker. | Verifier confirms zero silent `catch` blocks, explicit timeouts on external HTTP calls, and linear domain functions. |
| **Convention vs. Explicitness** | Hybrid Split | Use framework conventions for routing, file layout, DI, and serialization plumbing. Mandate explicit, readable code for state transitions, authorization checks, money math, side effects, and error mapping. | None. Magic or implicit behavior in auth, billing, or state changes is permanently banned. | Verifier blocks implicit middleware/hook side effects on financial writes, permission checks, or status updates. |
| **Fail Fast vs. Graceful Degradation** | Fail Fast on Integrity | Fail fast with explicit 4xx/5xx errors on invalid input, auth failures, missing config, illegal state transitions, or failed primary writes. Degrade gracefully ONLY on non-critical reads or optional third-party enrichments. | Non-critical UI widget, telemetry sink, or secondary recommendation feed whose failure must not block the core transaction. | Verifier checks that write failures abort cleanly with rollback and never return HTTP 200 with partial/corrupt state. |
| **Monolith First vs. Early Service Boundaries** | Modular Monolith | Build inside one deployable repository and one primary PostgreSQL database with strict module boundaries and separate module ownership of tables. | Approved ADR demonstrating independent scaling, regulatory isolation, or separate deployment cadence necessity. | Block any PR adding a new deployable service, broker, or secondary database without a signed ADR ID. |

### Explicit `IF / THEN` Override Enforcement
- `IF` a sub-agent claims an override trigger applies `THEN` it MUST cite the exact rule row and evidence in its task summary; Astra verifies the evidence before approving.
- `IF` an override requires a One-Way Door change (per `docs/ADR_GATES.md`) `THEN` Astra halts execution and requests human ADR approval—sub-agents cannot self-authorize One-Way overrides.
- `IF` a sub-agent introduces an abstraction to "prepare for future scale" without a concrete Slice 1 or ADR requirement `THEN` reject the diff immediately and require direct concrete implementation.

---

## 3. Context Hygiene & Diff Enforcement Rules

### Context Reset Protocol ("No Bandaging Concrete Cracks")
Astra MUST terminate and reset a sub-agent's context—spawning a clean instance with a tightened brief—rather than allowing iterative patching when ANY of the following occur:
1. **Two-Strike Failure:** The sub-agent fails to fix the same test, type error, or build failure after 2 consecutive attempts.
2. **Patch Stacking:** A fix introduces a new regression in previously passing tests or requires adding workaround flags/special cases to hide a structural mistake.
3. **Contract Drift:** The sub-agent misreads `schema.prisma`, invents fields/methods, or contradicts an active `PLAYBOOKS.md` rule twice in one session.
4. **Context Bloat:** The conversation exceeds 15 tool-call turns (Writer) or 8 tool-call turns (Verifier), or accumulates stale error logs from abandoned approaches.

**Clean-Slate Handoff Spec:** When resetting, Astra discards the failed session's reasoning trace and passes ONLY: (a) the original task spec, (b) the exact failing test output or root-cause diagnosis in under 10 lines, (c) the relevant `PLAYBOOKS.md` card, and (d) the git diff of what *not* to repeat.

### Hard Diff Limits & Anti-Drift Checks
Astra enforces these mechanical checks before invoking the Verifier sub-agent:

| Check | Hard Threshold / Rule | Action on Violation |
|---|---|---|
| **File Scope Allowlist** | 0 files modified outside assigned module + declared contract files | Immediate reject; revert unauthorized files |
| **Diff Size Budget** | Max 400 net changed lines and max 10 files per sub-agent task (excluding lockfiles/generated Prisma client) | Halt and decompose into smaller sequential subtasks |
| **Dependency Freeze** | 0 new entries in `package.json` unless explicitly listed in the task brief | Reject PR; route to `docs/ADR_GATES.md` if major runtime dep |
| **Type & Lint Integrity** | 0 new `@ts-ignore`, `@ts-expect-error` (unjustified), `as any`, `eslint-disable`, or `.skip`/`.only` tests | Automatic reject before Verifier runs |
| **Error Handling Integrity** | 0 empty `catch {}` blocks or swallowed promises returning fake defaults | Automatic reject |
| **Contract Mutability** | `schema.prisma` and frozen DTOs are read-only during feature implementation tasks | Hard stop; escalate per `docs/ADR_GATES.md` |
| **Verifier Dispatch** | Non-exempt diffs route to `subagent_type: independent-verifier` (model pinned by `.agents/agents/independent-verifier.md`, 8-tool-call cap) | Terminate and re-dispatch by name; never let a Verifier inherit the orchestrator's model |

### Sub-Agent Model Routing
Sub-agents are selected by `subagent_type`, so their model comes from the project agent file (`.agents/agents/*.md`), not from the orchestrator's LLM. `independent-verifier` and `feature-writer` are pinned to the `Default` profile. The orchestrator's own model is reserved for decomposition, gate decisions, ADR drafting, and escalations. A sub-agent running on the orchestrator's model is a dispatch defect: terminate it and re-dispatch by name. If the named type is unavailable, halt and report the defect instead of spawning an inheriting sub-agent.

---

## 4. Step 0 Protocol (Pre-Slice 1 Schema Check)

Astra executes this sequence **exactly once** on day zero against the initial `schema.prisma` draft before spawning any Slice 1 build sub-agents:

1. **Freeze Code Generation:** Block all application code tasks. No sub-agent may scaffold routes, controllers, or UI components against the unaudited `schema.prisma`.
2. **Load Playbook A:** Spawn a dedicated **Schema Auditor** sub-agent loaded with `ORCHESTRATOR_CORE.md`, `docs/ADR_GATES.md`, `.agents/skills/playbook-a-schema/SKILL.md` (Playbook A only), and the draft `schema.prisma`.
3. **Run Admin-Coupling & Domain Audit:** Instruct the Schema Auditor to produce `SCHEMA_AUDIT.md` classifying every model and field in the draft into:
   - **Core Domain Entity / Event** (business truth, independent of admin UI layout).
   - **Admin-UI Artifact** (screen-shaped columns, redundant display flags, denormalized form fields to strip or separate).
   - **Missing Invariants** (ownership/tenant keys, state transition fields replacing boolean soup, audit columns, FKs, `@@index` predicates, unsafe cascade rules).
4. **Partition Slice 1 vs. Parked Scope:** Identify the exact minimal set of tables required for **Slice 1**. Move all speculative or future-phase models out of active `schema.prisma` into `SCHEMA_BACKLOG.prisma` so build agents cannot accidentally couple to unverified tables.
5. **Human Sign-Off Gate:** Present `SCHEMA_AUDIT.md`, the revised Slice 1 `schema.prisma`, and any One-Way Door ADRs (tenant isolation model, primary key strategy, soft-delete convention, auth entity boundaries) to the human architect.
6. **Lock & Migrate:** Only after human sign-off, commit the initial Prisma migration, generate types, mark `schema.prisma` as **frozen for Slice 1**, and pass the Slice 0 -> Slice 1 Gate in `docs/ADR_GATES.md`.

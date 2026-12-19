# Repository Instructions — 6.3 Astra & Coding Sub-Agents

**Rule Precedence:** `docs/ADR_GATES.md` -> `ORCHESTRATOR_CORE.md` -> `.agents/skills/*/SKILL.md` -> Task Prompt.
**Full Governance Files:**
- Global laws, policy matrix, diff limits, Step 0: `ORCHESTRATOR_CORE.md`
- One-Way Doors, Hard-Stop triggers, ADR template, Go/No-Go gates: `docs/ADR_GATES.md`
- Consolidated risk-zone reference: `PLAYBOOKS.md` (loaded selectively via `.agents/skills/`)
- Sub-agent role templates: `prompts/ASTRA_MASTER.md`, `prompts/SCHEMA_AUDITOR.md`, `prompts/FEATURE_WRITER.md`, `prompts/INDEPENDENT_VERIFIER.md`
- File-based sub-agents with pinned models: `.agents/agents/independent-verifier.md`, `.agents/agents/feature-writer.md`
- Parked out-of-scope items / future models: `BACKLOG_PARKING.md`, `SCHEMA_BACKLOG.prisma`

## Day-Zero Hard Lock (Step 0 First)
- Until `SCHEMA_AUDIT.md` exists and **Gate A** (`docs/ADR_GATES.md`) is approved by the human, **do NOT write routes, controllers, services, DTOs, or UI code**.
- Execute Step 0 first using `prompts/SCHEMA_AUDITOR.md` and `playbook-a-schema`.

## Non-Negotiable Core Rules
1. **Thin vertical slice first (Gall's Law):** Build one working end-to-end flow (DB + API + auth + tests + minimal UI/client) before horizontal scaffolding.
2. **Modular monolith (Conway's Law):** Keep domain modules isolated behind exported interfaces; never import another module's internals or Prisma tables directly.
3. **Contract-gated parallelism (Brooks's Law):** Serialize edits to `schema.prisma`, migrations, shared contracts, auth core, and config files.
4. **Scope fencing (Zawinski's Law):** Do not add unrequested features, refactors, caches, or dependencies; log ideas as 2-line bullets in `BACKLOG_PARKING.md`.
5. **Independent verification (Linus's Law):** Never self-approve diffs >30 lines or any schema/auth/API/state mutation. Run a cold Verifier session with only the spec, raw `git diff`, and raw test logs.
6. **Hard diff limits:** Max 400 net changed lines and 10 files per task. Ban `@ts-ignore`, `as any`, `eslint-disable`, `.skip`/`.only`, and empty `catch {}`.
7. **Zero inference on One-Way Doors:** Destructive migrations, tenant/ownership changes, auth/RBAC changes, breaking API changes, new infra, or major dependencies require a paused ADR (`docs/ADR_GATES.md`).
8. **Model routing:** Dispatch every sub-agent by `subagent_type` (`independent-verifier`, `feature-writer`) so its model comes from `.agents/agents/*.md`, not from the orchestrator's LLM. The orchestrator's model is for decomposition, gates, and escalations only; a sub-agent that inherits it is a dispatch defect — terminate and re-dispatch by name.

## On-Demand Risk Skills (`.agents/skills/`)
Load only the skill matching the current task:
- `playbook-a-schema` — `schema.prisma`, migrations, data modeling
- `playbook-b-api-contracts` — endpoints, DTOs, validation schemas, webhooks
- `playbook-c-reliability` — mutations, transactions, external APIs, jobs, payments
- `playbook-d-state-auth` — status fields, approvals, RBAC, permissions, concurrency
- `playbook-e-performance` — list queries, reports, exports, batch jobs

## Codebase Intelligence (`codebase-memory-mcp`)
When `codebase-memory-mcp` tools are available in the session (see `.agents/skills/codebase-memory/SKILL.md`), use `index_repository` / `index_status` / `check_index_coverage` and graph tools (`search_graph`, `trace_path`, `get_code_snippet`, `search_code`, `detect_changes`) before multi-file edits. Fall back to direct file reads/grep if coverage gaps exist or the server is not loaded.

# Slice 1 — Task 4: Service 1.1 — Patch 2 of 7
## 60-day late-filing clock and derived lateness

You are executing Patch 2 ONLY of `prompts/TASK_4_SERVICE_1_1.md`
as the 6.3 Astra orchestrator and Feature Writer.

The workspace usually opens on `main`. §0.1 switches to the PR branch, and that
switch is expected — it is not a divergence, not a halt condition, and not a
reason to ask the owner for permission.

Read the repository files directly. Do not use codebase-memory-mcp.
Do not implement any portion of Patches 3–7.

---

## 0. Governance baseline — read before anything else

Governance head is `15f5b31` on `origin/main`
("chore: pin sub-agent models and make verifier dispatch mechanical").

PR #17's branch `feat/slice1-task4-service-1-1` was created from `e264013` and
originally stopped at `bb9dc03`, so it did not contain any of:

- `AGENTS.md` rule 8 (model routing)
- `.agents/agents/independent-verifier.md` — `model: Default`, terminal only, 8-call cap
- `.agents/agents/feature-writer.md` — `model: Default`, 15-turn cap
- `prompts/ASTRA_MASTER.md` §5 mechanical Law 5 exemption and §6b Verifier Budget
- `ORCHESTRATOR_CORE.md` Sub-Agent Model Routing and the Verifier Dispatch gate row
- this handover file

The project owner has already synced the branch by merging `origin/main` into it.

### 0.1 Establish the branch — expected, never a halt

A fresh workspace normally opens on `main`, and this clone is single-branch
(`remote.origin.fetch` tracks `main` only), so a plain `git fetch origin` will
not bring the PR branch into the repo. Both facts are normal. Select the
existing branch first; this is branch selection, not repair.

```bash
git status --porcelain
git fetch origin '+refs/heads/*:refs/remotes/origin/*'
git switch feat/slice1-task4-service-1-1 2>/dev/null || git switch -c feat/slice1-task4-service-1-1 origin/feat/slice1-task4-service-1-1
git merge --ff-only origin/feat/slice1-task4-service-1-1
```

Run those commands as written. They were verified from a fresh single-branch
clone on `main` and end on the branch with `git rev-list --count
HEAD..origin/main` = `0`. Do not substitute `git switch -c --track`: the ad-hoc
fetch above does not register tracking branches, so `--track` fails with
"starting point is not a branch".

Rules for this step:

- Being on `main`, or having no local copy of the branch, is NOT a failure and
  NOT a reason to halt. Run the commands above and continue.
- If `git status --porcelain` prints anything, stop and report those paths
  instead of switching or stashing.
- Only these are halt conditions: the branch does not exist on the remote, the
  checkout fails, or `git merge --ff-only` refuses because the local branch has
  diverged.
- Never reset, rebase, amend, force-push, or merge `main` into the branch. The
  sync merge already exists; `--ff-only` is the only merge permitted here.

### 0.2 Verify the sync

```bash
git rev-parse --abbrev-ref HEAD
git rev-list --count HEAD..origin/main
git log --oneline --graph -6
```

Confirm ALL of the following before editing:

1. HEAD is on `feat/slice1-task4-service-1-1`.
2. `git rev-list --count HEAD..origin/main` prints `0`.
3. HEAD contains a merge commit whose other parent is on `origin/main`.
4. `AGENTS.md` contains rule 8 ("Model routing").
5. `.agents/agents/independent-verifier.md` and `.agents/agents/feature-writer.md`
   exist in the working tree.

That merge commit is the **Patch 2 baseline**. Record its SHA as
`BASELINE_COMMIT` in the final report. Patch 1's verified head stays
`bb9dc03`; the merge adds governance files only.

If a check here fails after §0.1 succeeded, stop and report. Do not attempt a
second repair.

### 0.3 Reading governance

Read governance from the working tree (it now matches `origin/main`). If any
governance file differs from `git show origin/main:<path>`, `origin/main` wins
and you stop and report the divergence.

### 0.4 Verifier dispatch is not optional configuration

Every independent verification in §12 runs through
`subagent_type: independent-verifier`. That agent file pins `model: Default`.
A verifier spawned on the orchestrator's own model is a governance violation
(AGENTS.md rule 8) and must be terminated, not accepted.

---

## 1. Handover and verified baseline

Repository: `renzdeveyra/rptas-test`
Branch: `feat/slice1-task4-service-1-1`
Existing PR: https://github.com/renzdeveyra/rptas-test/pull/17

Latest verified Patch 1 commit:
`bb9dc03218e179fdd6a1f5cd21a273543a15c096`

Patch 1 commits:
- `331e32e` — Service 1.1 transfer intake and routing.
- `bb9dc03` — corrected land-area precedence and regression coverage.

Patch 1 received an independent cold Verifier PASS after the routing
correction:

https://app.all-hands.dev/canvas/conversations/ea936b71bef34e4c8bb55ef36c288041

Verified Patch 1 results:
- 149 unit tests passed.
- 31 e2e tests passed.
- Lint, both typechecks, build and git diff --check passed.
- 10 files, +399 net lines.
- No blocking findings.
- Gate B remains OPEN.

Before editing:
1. Inspect git status, current branch and HEAD.
2. Confirm the verified Patch 1 implementation is present.
3. Check PR #17's current state and exact-head CI results.
4. Confirm the §0.2 governance sync merge is HEAD's most recent merge and
   record its SHA as `BASELINE_COMMIT`.
5. If the branch has diverged, contains unexpected changes, or an
   unresolved owner hold exists, stop and report rather than resetting
   or overwriting anything.

Measure Patch 2's independent diff against `BASELINE_COMMIT` (the governance
sync merge commit), not against `bb9dc03` and not against pre-Patch-1 `main`.
Governance files carried in by that merge are not Patch 2 work and must not be
counted in Patch 2's file or line budget:

```bash
git --no-pager diff --stat BASELINE_COMMIT..HEAD
git --no-pager diff --stat BASELINE_COMMIT -- . ':(exclude).agents' ':(exclude)AGENTS.md' ':(exclude)ORCHESTRATOR_CORE.md' ':(exclude)prompts' ':(exclude)README_SETUP.md'
```

Do not commit, push, merge, open another PR, or modify PR #17 unless
the project owner explicitly authorizes it.

---

## 2. Mandatory governance and reading order

Read these files before implementation:

1. `AGENTS.md`
   - Rule 5 (independent verification) and rule 8 (model routing).
2. `docs/ADR_GATES.md`
3. `ORCHESTRATOR_CORE.md`
   - Law 5, the Verifier Dispatch gate row, and Sub-Agent Model Routing.
4. `prompts/FEATURE_WRITER.md`
   - Dispatch artifact is `.agents/agents/feature-writer.md`.
5. `prompts/INDEPENDENT_VERIFIER.md`
   - Dispatch artifact is `.agents/agents/independent-verifier.md`.
6. `prompts/ASTRA_MASTER.md`
   - §5 mechanical Law 5 exemption and §6b Verifier Budget.
7. `prompts/TASK_4_SERVICE_1_1.md`
   - Read §12 first, then the entire document.
   - Pay particular attention to §§2, 4, 5, 8, 10, 11 and 13.
8. `SCHEMA_AUDIT.md`
   - Human decisions 3, 6 and 7.
   - Service constraints §4.
9. `docs/SLICE1_DECISION_REGISTER.md`
10. `docs/DOMAIN_RULES_QC.md` §§2–3.
11. `docs/qc-services.json`
    - globalRules and Service 1.1.
12. Accepted ADR-001 through ADR-007.
13. `prisma/schema.prisma`
    - ServiceRequest
    - TaxDeclarationRequest
14. `src/modules/requests/working-days.ts`
15. Existing working-day and deadline tests under
    `src/modules/requests/`.
16. `src/modules/requests/requests.service.ts`
    - CLOCK_TOKEN
    - createIntakeRequest
    - findRequestForActor
17. All existing files in `src/modules/tax-declarations/`.
18. `test/transfer.fixture.ts`
19. `test/service-1.1.e2e-spec.ts`
20. `src/modules/payments/payments.service.ts` — READ ONLY,
    to understand the future payment boundary.

Load only the applicable risk-zone playbooks.

The approved schema remains frozen. Gate A has passed.
Do not rerun Step 0.

---

## 3. Patch 2 mission

Implement the pure, deterministic 60-calendar-day late-filing
calculation for Service 1.1 (Transfer of Ownership).

This patch establishes the single source of truth for derived
lateness that subsequent patches will consume.

It must determine:

- Which stored date starts the filing clock.
- The original 60-calendar-day deadline.
- The applicable deadline after weekend/holiday adjustment.
- Whether the original filing was timely or late.

Do not implement the workflow gates themselves in this patch.

The calculation must be reusable by future complete-evaluation,
Station 1 and Station 6B posting logic without duplicating date
arithmetic.

No database reads or writes are necessary inside the pure helper.
No new persistent fields are permitted.

---

## 4. Writable file allowlist

Preferred scope:

- `src/modules/tax-declarations/late-filing.ts`
- `src/modules/tax-declarations/late-filing.spec.ts`

Only if demonstrably necessary for clean integration:

- `src/modules/tax-declarations/tax-declarations.service.ts`
- `src/modules/tax-declarations/tax-declarations.spec.ts`
- `test/transfer.fixture.ts`

Prefer the two-file implementation if it satisfies the requirements.
Do not introduce unused NestJS providers or speculative abstractions.

The shared working-day implementation is an existing public helper.
Consume it rather than modifying it.

The Patch 1 RequestsService authorization was explicitly limited to
optional authority-upload metadata on createIntakeRequest.
It is NOT a general authorization to modify RequestsService.

No edits to:

- `src/modules/requests/`
- `src/modules/payments/`
- `src/modules/certifications/`
- `src/modules/identity/`
- `src/app.module.ts`
- `src/app.setup.ts`
- `src/config/env.ts`
- `src/prisma/`
- `prisma/schema.prisma`
- `prisma/migrations/`
- `prisma/seed.ts`
- `package.json`
- `package-lock.json`
- `docs/qc-services.json`
- `docs/qc-rbac-matrix.json`
- `AGENTS.md`
- `.agents/agents/`
- Existing governance documents or task prompts.

If another file genuinely needs modification, stop and request a
narrow scope exception. Do not silently expand the allowlist.

---

## 5. Binding domain rules

### 5.1 Exact stored inputs

Use the actual schema names:

ServiceRequest:
- `submittedAt` — original filing timestamp.
- `documentsCompletedAt` — separate documentary completion timestamp;
  never a penalty-clock input.

TaxDeclarationRequest:
- `tctIssuedAt` — nullable PostgreSQL DATE.
- `rdReleasedAt` — nullable PostgreSQL DATE.
- `rdReleaseReference` — nullable string.
- `deedDate` — audit metadata only; never a penalty-clock input.

Do not invent alternative field names.

### 5.2 Clock-start precedence

Use `rdReleasedAt` ONLY when both conditions are satisfied:

1. `rdReleasedAt` is present.
2. `rdReleaseReference` is present and nonblank after trimming.

Otherwise use `tctIssuedAt`.

A Registry of Deeds release date without evidence must not override
the title issuance date.

A reference without a release date does not establish a new clock
start.

An evidenced RD release date is valid even when tctIssuedAt is null.

If neither a usable RD release date nor tctIssuedAt is available,
lateness is undecidable.

Do not classify an undecidable filing as timely or late.
Expose that condition explicitly so the future complete-evaluation
gate can reject it with HTTP 400.

Do not implement complete-evaluation in Patch 2.

### 5.3 Calendar calculation

The statutory period is 60 CALENDAR DAYS, not 60 working days.

Calculate:

    originalDueDate = clockStart + 60 calendar days

    effectiveDueDate =
        extendToNextWorkingDay(originalDueDate, calendar)

    late =
        ManilaCalendarDate(submittedAt)
        > ManilaCalendarDate(effectiveDueDate)

The clock-start date is day zero.

The entire effective due date is timely.
A filing becomes late on the next Manila calendar day.

Do not compare the filing timestamp against midnight at the beginning
of the due date. That would incorrectly penalize a filing made later
during day 60.

### 5.4 Manila timezone and PostgreSQL DATE semantics

Quezon City uses Asia/Manila, UTC+08:00.

The implementation must distinguish:

- PostgreSQL DATE values representing calendar dates.
- PostgreSQL TIMESTAMPTZ values representing instants.

Use the existing public working-day utilities, including:

- `toManilaDateKey`
- `extendToNextWorkingDay`
- `HolidayCalendar`
- `DEFAULT_HOLIDAY_CALENDAR`

Inspect their current implementations and signatures before use.

Preserve the calendar date represented by Prisma's DATE fields.
Do not accidentally shift a date across a calendar boundary through
the server's local timezone.

Do not use server-local getDate(), setDate(), getDay() or locale
formatting for statutory date arithmetic.

Do not use a naive elapsed-milliseconds comparison between the
original submission instant and an unadjusted deadline instant.

### 5.5 Holiday handling

Reuse the existing shared holiday calendar.

- A Saturday deadline rolls forward.
- A Sunday deadline rolls forward.
- A configured holiday rolls forward.
- Consecutive weekend and holiday dates are handled correctly.
- The resulting deadline is the next valid working day.

Honor the existing calendar's `coveredThrough` behavior.

Do not silently treat dates beyond calendar coverage as working
days. Do not extend calendar coverage or invent holiday data.

Provide deterministic tests with an explicitly supplied calendar.
Do not depend on the machine's current date or timezone.

### 5.6 Original submission is immutable

The original `ServiceRequest.submittedAt` is the only filing
timestamp used to determine lateness.

None of these may reset or alter the penalty clock:

- Evaluation time.
- Documentary screening time.
- Return-for-compliance time.
- Notification time.
- Resubmission time.
- `documentsCompletedAt`.
- RPT verification time.
- Payment time.
- Station processing time.
- Current system time.

A timely original filing must remain timely even if documentary
completion occurs months later.

A late original filing must remain late after resubmission.

### 5.7 Clock injection and purity

The calculation must be deterministic from its explicit inputs.

Use the stored original `submittedAt` as the filing instant.
Where a current clock is genuinely needed, follow the existing
`CLOCK_TOKEN` convention. Do not introduce a second clock mechanism.

Do not call Date.now() or new Date() without an explicit input
inside the pure calculation.

Do not mutate input Date objects or the supplied holiday calendar.

### 5.8 No persistence or payment behavior

Lateness is derived, never persisted.

Do not add:
- `isLate`
- `lateFiling`
- `penaltyRequired`
- Any new database column or migration.

The approved penalty is PHP 2,000 once per late transfer request,
but pricing, order issuance and receipt verification belong to
PaymentsService and Patch 4.

Patch 2 must not calculate money, issue orders, verify receipts,
change statuses or write audit events.

---

## 6. Suggested helper contract

Keep the implementation small, typed and domain-specific.

A suitable starting point is an exported pure function such as:

    deriveTransferLateness(input, calendar)

with explicitly typed stored inputs and a result that identifies:

- Selected clock source.
- Clock-start date.
- Unadjusted deadline.
- Adjusted deadline.
- Derived late/timely outcome.

Represent an unavailable clock start explicitly and safely.
A discriminated union is acceptable if it prevents downstream callers
from treating an undecidable result as a timely filing.

The precise function and result names are not frozen.
Choose the simplest implementation consistent with existing
repository conventions.

Do not build:
- A generic deadline engine.
- A new calendar service.
- A date utility framework.
- A new configuration mechanism.
- An external date-library dependency.

Do not duplicate the existing weekend and holiday traversal logic.

---

## 7. Required Vitest coverage

Write focused tests using real date calculations and the existing
working-day implementation. No mocked date arithmetic.

At minimum cover the following:

### Basic boundaries

1. Filing on day 59 — timely.
2. Filing on day 60 — timely.
3. Filing at the final millisecond of day 60 in Manila — timely.
4. Filing at midnight at the start of day 61 in Manila — late.
5. Filing after day 61 — late.

Use a weekday deadline with no holiday adjustment for these tests.

### Concrete timezone regression case

Using an explicit calendar without intervening deadline holidays:

    tctIssuedAt: 2026-01-05
    originalDueDate: 2026-03-06

Expected:

    submittedAt: 2026-03-06T15:59:59.999Z
    Manila:      2026-03-06 23:59:59.999
    Result:      TIMELY

    submittedAt: 2026-03-06T16:00:00.000Z
    Manila:      2026-03-07 00:00:00
    Result:      LATE

Calculate expected values independently in the tests rather than
using the production helper to construct its own expected result.

### Weekend and holiday adjustment

6. Saturday deadline extends to Monday.
7. Sunday deadline extends to Monday.
8. Weekday holiday extends to the next working day.
9. Weekend followed by a Monday holiday extends to Tuesday.
10. Filing on the extended deadline is timely.
11. Filing on the day after the extended deadline is late.
12. Calendar coverage exhaustion does not silently classify the
    filing as timely or late.

### RD release evidence

13. Evidenced rdReleasedAt overrides tctIssuedAt.
14. rdReleasedAt without a reference falls back to tctIssuedAt.
15. rdReleasedAt with a whitespace-only reference falls back to
    tctIssuedAt.
16. Reference without rdReleasedAt falls back to tctIssuedAt.
17. Evidenced rdReleasedAt works when tctIssuedAt is null.
18. No usable clock start produces an explicit undecidable result.

### Compliance independence

19. Timely initial filing remains timely after a later documentary
    completion or simulated resubmission.
20. Late initial filing remains late after resubmission.
21. deedDate does not influence the calculation.
22. Input dates remain unchanged after calculation.

Use parameterized tests where appropriate, but preserve meaningful
test names and independently derived expectations.

The tests must not require a live database, external service, or
production holiday feed.

---

## 8. Preserve Patch 1 decisions

Do not reopen or regress these verified decisions:

- ServiceRequest.ownerId is the transferee for Service 1.1.
- Property.ownerId remains unchanged until atomic posting.
- Source TD must be ACTIVE and match the property.
- Legacy source TDs with null faasRecordId remain acceptable.
- Authority uploads are request-scoped and Requests-owned.
- Authority uploadedById comes from the authenticated principal.
- Staff-assisted filings have citizenProfileId = null.
- Property.lotAreaSqm takes precedence for land-area routing.
- sourceTd.declaredArea is a fallback only for LAND properties
  when lotAreaSqm is null.
- No Service 2.1 behavior changes.

The intake-versus-supersession race remains on the native PostgreSQL
acceptance checklist before posting is enabled. Do not attempt to
resolve it in Patch 2.

---

## 9. Explicitly out of scope

Do not implement any of the following:

- Evaluation or compliance endpoints.
- Return-for-compliance, resubmit or discard.
- Documentary screening or DOCUMENTS_SCREENED audit events.
- RPT verification or its injectable source.
- complete-evaluation.
- Payment authorization changes (D2).
- Payment settlement and duplicate-order rules (D3).
- AWAITING_PAYMENT transitions.
- Stations 1–6.
- FAAS creation.
- Draft TD creation or posting.
- Release or mailing.
- ADR-008 integration.
- H-07 or B-02 remediation.
- Native PostgreSQL acceptance tests.
- New endpoints or DTO fields.
- Decision-register updates reserved for Patch 7.
- Any change to Service 2.1.

Do not mark Gate B passed.

---

## 10. Engineering constraints

- Maximum 10 files and 400 net changed lines for Patch 2.
- Prefer two files and substantially fewer than 400 lines.
- No new dependencies.
- TypeScript ESM + NodeNext.
- Every relative import must carry a `.js` specifier.
- Vitest only.
- No `as any`.
- No `@ts-ignore` or `@ts-expect-error`.
- No `eslint-disable`.
- No `.skip` or `.only`.
- No empty catch blocks.
- No weakening existing assertions.
- No unrelated formatting or refactoring.
- No changes to locked contracts.
- No direct cross-module Prisma access.
- No schema or RBAC changes.

If an unresolved domain invariant is encountered, stop and ask.
Do not invent a policy to make a test pass.

---

## 11. Mandatory verification

Run all seven commands against the final Patch 2 diff:

    npm test
    npm run test:e2e
    npm run lint:check
    npm run typecheck
    npm run typecheck:ts6
    npm run build
    git diff --check

In addition, run the focused late-filing tests under at least two
different process timezones, for example:

    TZ=UTC npm test -- src/modules/tax-declarations/late-filing.spec.ts

    TZ=America/Los_Angeles npm test -- src/modules/tax-declarations/late-filing.spec.ts

Use the actual test filename if different.

The same contractual outcomes must hold regardless of the machine's
timezone.

Capture raw command output, exit codes, test counts and the complete
Patch 2 diff, including newly created files.

Do not report a successful check unless it actually ran and exited 0.

Existing verified baseline:
- 149 unit tests.
- 31 e2e tests.

New unit tests should increase the unit count. Existing tests must
continue to pass.

---

## 12. Mandatory independent cold verification

After implementation and successful automated verification, dispatch a fresh
cold Verifier with `subagent_type: independent-verifier`. That agent file pins
`model: Default`; the verifier must never run on the orchestrator's model.

If `independent-verifier` does not resolve in this runtime, HALT and report
`VERIFIER_DISPATCH_FAILED`. Do NOT fall back to a generic subagent type — that
inherits the orchestrator's model and violates AGENTS.md rule 8.

Verifier budget (`prompts/ASTRA_MASTER.md` §6b):

- 8 tool calls maximum. On breach, terminate and re-dispatch with a narrower
  evidence package, never with a longer prompt.
- Evidence package only: this task specification, the applicable governance and
  playbook card names, the verified Patch 1 baseline, `BASELINE_COMMIT`, the
  explicit Patch 2 writable allowlist, `git diff --stat`, the changed hunks, and
  the raw automated verification logs.
- Read scope: `FILE_ALLOWLIST`, frozen contracts, and the diff. No prior session
  logs, no chat history, no `BACKLOG_PARKING.md`.
- Never resume a verifier that returned `REJECT_FIXABLE`, `RESET_WRITER_CONTEXT`
  or `HALT_ESCALATE_HUMAN`. After the fix, dispatch a fresh one.

Do not send the Writer's reasoning trace.
Do not self-approve.
Do not substitute a Writer self-review for the independent session.

Require an explicit verdict:

    VERDICT: PASS | REJECT_FIXABLE |
             RESET_WRITER_CONTEXT | HALT_ESCALATE_HUMAN


    MECHANICAL_GATES: PASS | FAIL
    POLICY_AND_PLAYBOOKS: PASS | FAIL
    TEST_EVIDENCE: PASS | FAIL
    TOOL_CALLS_USED: <n>/8

The Verifier must specifically inspect:

1. Calendar days versus working days.
2. Manila midnight boundary behavior.
3. PostgreSQL DATE versus TIMESTAMPTZ handling.
4. RD evidence precedence and blank-reference handling.
5. Weekend and holiday extension.
6. Calendar coverage exhaustion.
7. Original submittedAt immutability.
8. Absence of premature payment or workflow implementation.
9. Scope and diff-budget compliance against `BASELINE_COMMIT`.
10. Regression protection for Patch 1 and Service 2.1.

If independent verification is unavailable, report
READY_FOR_VERIFICATION and stop.

If the Verifier rejects the patch, address only the findings within
the approved scope, rerun verification, and obtain a fresh verdict.
Follow the governance reset and escalation rules.

---

## 13. Required final handover report

Return:

    STATUS: READY_FOR_VERIFICATION |
            INDEPENDENT_PASS |
            HALT_AND_ESCALATE


    TASK_ID: SLICE1-TASK4-SERVICE-1-1-PATCH-2
    BASELINE_COMMIT:
    BRANCH:
    NET_DIFF_STATS:
    GOVERNANCE_BASELINE: 15f5b31
    VERIFIER_DISPATCH: independent-verifier (model=Default)
    VERIFIER_COST: <tool_calls>/8
    INDEPENDENT_VERDICT:


Include:

1. Files created or modified with individual net line counts.
2. The final helper signature and result contract.
3. A concise explanation of the selected clock start and
   Manila deadline comparison.
4. A table of the boundary and evidence-precedence test cases.
5. All verification command results, exit codes and counts.
6. Results of the cross-timezone tests.
7. The independent Verifier session link and verdict.
8. Any unresolved findings or policy questions.
9. Confirmation that no later-patch code was introduced.
10. Confirmation that no commit, push or merge occurred.
11. Confirmation that the governance sync merge was HEAD before any Patch 2
    edit, and that no governance file was modified.

STOP after the Patch 2 report.

Do not begin Patch 3 without an independent PASS and explicit
instruction from the project owner.

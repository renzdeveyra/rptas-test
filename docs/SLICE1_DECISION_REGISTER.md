# Slice 1 decision register

Read this before changing Service `2.1` (Certified True Copy of Tax Declaration), Service `1.1` (Transfer of Ownership), or their shared workflow. These are known requirements and unresolved policy choices, not work that was overlooked. The project owner can approve prototype behavior now and revisit it with Quezon City stakeholders. An approved prototype direction is not an accepted production policy, a merged implementation, or permission to change frozen contracts. Follow [ADR_GATES.md](ADR_GATES.md) for those approvals.

## Approved by the project owner, 2026-12-19 (all "A" options)

Decisions for the prototype and the interim workflow. They do not settle permanent production policy and they do not unlock the schema.

1. **Compliance dates.** Clear the active dates when a new deficiency cycle starts. Preserve the old dates in audit history. Do not backfill old cases or rewrite existing logs.
2. **Delivery references.** Record a supplied reference as unverified. A reference alone never proves delivery and never starts the clock.
3. **Interim behavior.** Pause non-compliance discard and keep resubmission open, including for cases carrying old, unverified deadlines.
4. **Served notice.** Open policy. Ask the process owner what evidence counts as service and which timestamp starts the clock.
5. **RPT source.** Keep ADR-008 in draft. Ask the system owner to confirm the source, the interface, and the tax period.
6. **RPT source unavailable.** Block advancement. Staff attestation may be recorded, but it does not count as verification.

## Where the code stands

| Item | State |
|---|---|
| `main` baseline | `e703b68`. Return for compliance records the deficiency and leaves `complianceNotifiedAt`/`complianceDueAt` null; non-compliance discard returns `409` for Service `2.1`; resubmission stays open. |
| [PR #13](https://github.com/renzdeveyra/rptas-test/pull/13) — interim compliance behavior | **Merged** (`d9e635a`, merge `126dd73`). Implements decisions 1–3 for Service `2.1`. |
| [PR #11](https://github.com/renzdeveyra/rptas-test/pull/11) — ADR-008 | **Open, draft.** Head `4d6b5f4`. Records decision 6 as a rule for the future integration. No runtime change, no schema change. |
| Runtime RPT verification | Unchanged. The endpoint still advances on a caller-supplied boolean plus a free-text reference. ADR-008 does not describe current behavior. |
| Schema, migrations, dependencies, roles, Service `1.1` | Unchanged by this pass. `certification_number` uniqueness and the `2.1` role split remain open below. |

## Slice 1 Task 4 rules approved 2026-12-19

These three rules exist so the next agent does not move the gate back to `evaluate` or mistake approval for posting.

| Rule | Decision | Why it is written down |
|---|---|---|
| **Documentary screening vs. processing** | `UNDER_EVALUATION` is screening, not substantive processing and not a processing clock. `evaluate` stays open to incomplete cases so staff can inspect and return them. The completeness gate is at the exit from screening, before `verify-rpt`: `verify-rpt` requires a recorded complete screening decision that postdates the most recent return. `complete-evaluation` does not re-run the checklist. | Gating entry to `evaluate` would strand the cases staff need to return; re-running the checklist at `complete-evaluation` would create two sources of truth. |
| **Checklist, recorded by a reviewer** | Baseline is `docs/qc-services.json:41–50` — the required form plus the seven `standardDocuments` — plus representative authority when the capacity requires it. An authorized staff member reviews each applicable item and records the outcome against the case in a `DOCUMENTS_SCREENED` audit entry; no automated verification and no new table. A condo's non-condo photo is `NOT_APPLICABLE` with a reason, because the schema has no unit type. `UPDATED_RPT_PAYMENT` satisfies its item only and never substitutes for RPT verification. A clean filing advances with `documentsCompletedAt` null. | A blanket attestation lets a case advance with no evidence, and a paid RPT is not evidence of documentary completeness. |
| **TD visibility** | A TD is current only when `ACTIVE`. The `APPROVED` row between Station 6A and 6B is visible only inside the authorized case workflow. The `ACTIVE` predicate lives in one shared read path, not in each endpoint; ordinary lists, id and `tdNumber` lookups and source-TD selection exclude `DRAFT` and `APPROVED`; an authorized history query may include `SUPERSEDED`, and case workers may see `DRAFT`/`APPROVED` for the case they handle. | Approval is not posting. Without one shared predicate, a future endpoint will list an unposted replacement as the current TD. |

## Open items

| Topic and status | Approved interim behavior | Open question and evidence needed |
|---|---|---|
| **Compliance notice — interim approved; permanent rule open.** | The merged code clears the active dates in the transaction that records the deficiency, changes status and appends the audit event; the replaced dates move into the audit snapshot. A supplied delivery reference is stored as unverified and cannot start a clock. Non-compliance discard returns `409` for Service `2.1` with no status change and no discard log, including legacy rows; resubmission stays open. No flag reopens discard from an old date. | Which channel events count as served for each channel, which timestamp starts the 15-working-day period, and what fallback applies when an applicant never acknowledges? Do not treat portal publication, a queue ID, or a staff reference as proof by default. Bring the process owner's written rule. |
| **RPT payment verification — fail-closed direction approved; source and contract open.** | An unavailable, disabled, or unconfigured source leaves the case unverified and unable to advance. Staff attestation is recorded separately and never satisfies verification. Synthetic results stay in tests or isolated demos. Recorded in ADR-008; the runtime does not enforce it yet. | Which system is authoritative for current RPT status, does it expose a read-only query, which property identifier and tax period does it accept, and what counts as current? Verify paid, unpaid, unavailable, and mismatched property/period results against the agreed contract. |
| **Official certificate number — uniqueness scope open; schema locked.** | The schema uniquely constrains the certification record's `requestId`, not its nullable `certificationNumber`. The same number can be used on different requests. Do not silently renumber issued records or assume a uniqueness check is deployed. | Ask the records owner whether the namespace is office-wide or scoped by year, series, or another identifier, and how legacy blanks and duplicate numbers should be handled. Inspect normalized duplicates before any approved forward migration. Test a collision across two requests: the losing print returns `409` and leaves no partial record, output, status change, or audit event. |
| **Service `2.1` role split — direction approved; enforcement follow-up.** | Use ARMD `ASSESSMENT_CLERK_III` for RPT verification and OP issuance, and ARMD `ASSESSMENT_CLERK_II` for OR verification, as documented in [SCHEMA_AUDIT.md](../SCHEMA_AUDIT.md). No supervisor expansion, no matrix edit, and no change to Service `1.1` role scope in that patch. Follow the RBAC gate before changing the runtime boundary. | Test each allowed role and `403` for the other roles, including PVSD staff with a shared permission. Any coverage exception is a separate policy decision. |
| **Representative authority — case linkage required; verification policy open.** | Authority belongs to the individual filing, not a reusable person profile. An upload attached to the case proves where it was filed; it does not establish that it grants authority. | Confirm what staff must validate for individual and corporate authority, who records that decision, and when it gates processing. Test missing, mismatched, and wrong-case evidence. |
| **Service `1.1` compliance notice — interim behavior approved (2026-12-19).** | The owner extended the `2.1` interim behavior to `1.1`: no deadline is set without verified service, so a return records the deficiency and leaves the notice dates null; replaced dates move to the audit snapshot; delivery references stay unverified; non-compliance discard returns `409`; resubmission stays open; and the original `submittedAt` is preserved so the separate 60-day penalty clock is unaffected. This supersedes "discard only after 15 working days from notification" in `SCHEMA_AUDIT.md` §2 for both services. | The permanent question is the same as the `2.1` row: which events count as served and which timestamp starts the clock. Do not restore deadline-based discard until a served-notice record exists. |
| **Service `1.1` ownership mapping — approved (2026-12-19): Option A.** | `ServiceRequest.ownerId` is the transferee: intake creates that `PropertyOwner` and sets the request owner to it, and the transferor is `sourceTd.declaredOwnerId`. Posting sets `Property.ownerId` and `TaxDeclaration.declaredOwnerId` from the request owner, inside the posting transaction only. `ownerId` therefore means "owner at filing" for `2.1` and "new owner" for `1.1`; the owner accepted that asymmetry explicitly. | Settled. `Property.ownerId` stays unchanged at intake, evaluation and print, and changes only in posting — test it. |

## Gate B handoff

- Audited main baseline: `e703b68`. [PR #10](https://github.com/renzdeveyra/rptas-test/pull/10) restricted evaluation to intake and added Manila working-day handling. [PR #12](https://github.com/renzdeveyra/rptas-test/pull/12) added native PostgreSQL coverage of CTC competing writes and rollback; that does not prove a complete DB-backed API flow or the missing Service `1.1` workflow.
- PR #13 is merged: deployed behavior clears the notice dates on return and refuses non-compliance discard for Service `2.1`. PR #11 remains open and draft, so there is still no verified RPT path.
- Update the relevant row when policy is confirmed, citing the accepted ADR or approved scope, then link the implementation and independent verification. Keep pending items out of the accepted rules until approved. Do not close Gate B just because a demo works or CI is green.

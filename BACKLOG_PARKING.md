# BACKLOG_PARKING.md

Out-of-scope features, refactors, caches, and ideas parked under **Law 4 (Zawinski's Law vs. Minimalism)**.
Sub-agents append max 2 lines per item here instead of implementing unrequested code.

<!-- Format: - [YYYY-MM-DD | Task ID | Module] Short idea — why deferred -->

- [2026-12-18 | Slice1-T2/T3 | payments] `Payment` has no `paymentMethod` column — the OR verifier records the method in the audit snapshot only; add a column when the CTO handoff is specified.
- [2026-12-18 | Slice1-T2/T3 | payments] No active/inactive flag on `ServiceFee` — fee "active" is inferred from catalog membership for the request's `ServiceType`.
- [2026-12-18 | Slice1-T2/T3 | certifications] `ALLOWED_CERT_TRANSITIONS` also serves Service 1.1 payments; extract a shared request state machine when the 1.1 pipeline lands.
- [2026-12-19 | Slice1-T4 | tax-declarations] Documentary completeness is inferred from `deficiencyRemarks` plus `documentsCompletedAt` because no column records the latest staff check — add a dedicated completeness field when the schema opens.

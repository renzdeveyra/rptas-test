# BACKLOG_PARKING.md

Out-of-scope features, refactors, caches, and ideas parked under **Law 4 (Zawinski's Law vs. Minimalism)**.
Sub-agents append max 2 lines per item here instead of implementing unrequested code.

<!-- Format: - [YYYY-MM-DD | Task ID | Module] Short idea — why deferred -->

- [2026-12-18 | Slice1-T2/T3 | payments] `Payment` has no `paymentMethod` column — the OR verifier records the method in the audit snapshot only; add a column when the CTO handoff is specified.
- [2026-12-18 | Slice1-T2/T3 | payments] No active/inactive flag on `ServiceFee` — fee "active" is inferred from catalog membership for the request's `ServiceType`.
- [2026-12-18 | Slice1-T2/T3 | certifications] `ALLOWED_CERT_TRANSITIONS` also serves Service 1.1 payments; extract a shared request state machine when the 1.1 pipeline lands.
- [2026-12-19 | Slice1-T4 | tax-declarations] The documentary screening verdict lives only in the audit log, because no column or table records it — add a screening record when the schema opens.
- [2026-12-19 | Slice1-T4 | tax-declarations] `Property.propertyType` has no unit-type discriminator (LAND/BUILDING/MACHINERY/OTHER), so non-condo photo applicability is a reviewer decision — add a unit-type field when the schema opens.

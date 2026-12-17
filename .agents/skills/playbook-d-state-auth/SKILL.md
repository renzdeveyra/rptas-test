---
name: playbook-d-state-auth
description: "Enforce explicit state transition maps, server-side authorization checks, tenant scoping, and transactional audit logs. Use for status fields, approvals, RBAC, permissions, or concurrent state updates."
---

# Playbook D: Consistency, State Machines & Auth Boundaries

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

---
name: playbook-b-api-contracts
description: "Enforce strict request validation, explicit response DTOs, standard error envelopes, pagination, versioning, and Hyrum's Law containment. Use when building endpoints, routes, controllers, DTOs, schemas, or webhooks."
---

# Playbook B: Public & Internal API Contracts

### 1. Boundary DTO & Validation Discipline
- **No Raw Prisma Leaks:** Endpoints and exported module functions MUST NEVER return raw Prisma model instances. Map every response through an explicit serializer/DTO function whitelisting exact fields.
- **Strict Ingress Validation:** Validate `params`, `query`, and `body` at the route/controller boundary using a runtime schema validator (e.g., Zod). Configure write-body schemas in `.strict()` mode to reject unexpected keys.
- **Canonical Types:** Serialize money as integer minor units (e.g., `amountCents: number`) or fixed-precision decimal strings—never IEEE 754 floats. Serialize dates exclusively as ISO-8601 UTC strings.

### 2. Standard Error Envelope
Every non-2xx response MUST conform to one consistent envelope; never expose stack traces, SQL snippets, or raw Prisma error codes (`P2002`, `P2025`):
```json
{
  "error": {
    "code": "RESOURCE_CONFLICT",
    "message": "Human-readable safe summary.",
    "details": [{ "field": "email", "issue": "Already registered" }],
    "requestId": "req_01J..."
  }
}
```
- Map Prisma known errors explicitly at the boundary (`P2002` -> `409 RESOURCE_CONFLICT`, `P2025` -> `404 NOT_FOUND`, `P2003` -> `400 INVALID_REFERENCE`).

### 3. Pagination & Versioning Contract
- **Pagination:** Every list endpoint MUST require or default a bounded `limit` (default `25`, hard max `100`). Prefer cursor pagination (`cursor`, `limit`) for tables expected to grow past 10k rows; always enforce a deterministic tie-breaker sort (`ORDER BY createdAt DESC, id DESC`).
- **Versioning:** Prefix external HTTP APIs with `/api/v1/...`. Additive optional response fields are non-breaking; renaming, removing, narrowing types, or changing error codes are breaking changes requiring an ADR (`docs/ADR_GATES.md`).

### 4. Hyrum's Law Containment Across Sub-Agents
- Freeze module contract files (`contracts/*.ts`) before parallel sub-agents consume them.
- Never overload one field with two meanings (e.g., `metadata: Json` acting as an undocumented schema between modules).
- Document exact nullability (`null` vs. omitted key) and sort order in contract tests so consumers cannot depend on accidental runtime quirks.

# ADR-007: Enable security headers and Fetch-Metadata CSRF protection
- **Status:** Accepted
- **Date:** 2026-12-18 | **Author:** Astra

## Context
Task 1 introduces the first state-changing endpoint (`POST /auth/login`) while the app sends no security headers and accepts any cross-origin POST. Retrofitting after mutations exist means re-testing every write path.

## Decision
Call `app.useSecurityHeaders()` (helmet 8 defaults, drops `X-Powered-By`) and `app.enableCsrfProtection()` at bootstrap.
CSRF is Fetch Metadata (`Sec-Fetch-Site`) with an `Origin`/`Host` fallback, not a token: safe methods pass, cross-origin writes get `403`.
Add no `trustedOrigins` or `exclude` yet; `X-Forwarded-Host` is ignored, so a proxy must preserve `Host` or be listed.

## Rejected Alternative
- **Option:** Token-based CSRF (double-submit cookie) — **Why rejected:** Requires session state or client cooperation the SPA does not have; Fetch Metadata needs no client change.

## Reversibility & Blast Radius
- **Door:** One-Way | **Blast Radius:** Every response header and every state-changing request; future webhooks and non-browser clients

## Affected Modules & Schema
- `src/main.ts`; no schema change. Later: `modules/identity` (`POST /auth/login`) and any webhook route.
## Rollback Plan
- Delete the two bootstrap calls and redeploy; no data or contract migration. For one broken client, prefer `trustedOrigins` (browser) or `exclude` (server-to-server) over disabling globally.
## Verification Proof
- Live on `node dist/main`: `POST /` with `Origin: https://evil.example` -> 403; `Sec-Fetch-Site: cross-site` -> 403; same-origin -> routed; `GET` cross-origin -> 200. Headers present on both 200 and 403; `X-Powered-By` absent.

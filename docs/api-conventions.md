# API conventions

These conventions guide future endpoints; only health endpoints exist in the Phase 1 API.

- **Base path/version:** `/api/v1`; introduce a new version for incompatible changes.
- **Resources:** plural nouns, lowercase, hyphenated only where needed; nested paths only for clear ownership (for example `/sales/:saleId/items`).
- **Methods:** GET reads; POST creates/actions; PUT replaces; PATCH partially updates; DELETE only for resources whose lifecycle permits deletion. Never permanently delete completed sales.
- **Status codes:** 200 read/update, 201 created, 204 successful no-content, 400 malformed input, 401 unauthenticated, 403 forbidden, 404 absent, 409 conflict, 422 semantic validation failure, 429 rate limited, 500 unexpected failure, 503 dependency unavailable.
- **Success envelope:** `{ "success": true, "data": ..., "meta": ... }` where useful. Existing health payloads are deliberately minimal.
- **Error envelope:** `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`. Never send stack traces, SQL messages, or secrets in production.
- **Validation:** validate and normalize at the API boundary; reject invalid input with stable field-level details. Services must still enforce business invariants.
- **Authentication:** future sessions should use Secure, HttpOnly, appropriately scoped SameSite cookies and CSRF protection for state-changing requests; enforce roles on the backend.
- **Pagination:** use bounded `limit` and opaque cursor or documented page/offset; return pagination metadata consistently.
- **Filtering/sorting:** allow-list supported filter and sort fields; reject unknown sort keys. Use ISO 8601 timestamps and document the business timezone (proposed Asia/Manila).
- **Idempotency:** require an idempotency key for checkout creation; store and replay the result safely under a unique constraint.
- **Money:** represent values consistently with currency and decimal precision; never trust client-computed totals.

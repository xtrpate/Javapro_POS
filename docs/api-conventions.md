# API conventions

These conventions apply to the versioned Express API. Authentication, user administration, and catalog endpoints are implemented; checkout and operational modules remain future work.

- **Base path/version:** `/api/v1`; introduce a new version for incompatible changes.
- **Resources:** plural nouns, lowercase, hyphenated only where needed; nested paths only for clear ownership (for example `/sales/:saleId/items`).
- **Methods:** GET reads; POST creates/actions; PUT replaces; PATCH partially updates; DELETE only for resources whose lifecycle permits deletion. Never permanently delete completed sales.
- **Status codes:** 200 read/update, 201 created, 204 successful no-content, 400 malformed input, 401 unauthenticated, 403 forbidden, 404 absent, 409 conflict, 422 semantic validation failure, 429 rate limited, 500 unexpected failure, 503 dependency unavailable.
- **Success envelope:** `{ "success": true, "data": ..., "meta": ... }` where useful. Existing health payloads are deliberately minimal.
- **Error envelope:** `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`. Never send stack traces, SQL messages, or secrets in production.
- **Validation:** validate and normalize at the API boundary; reject invalid input with stable field-level details. Services must still enforce business invariants.
- **Authentication:** server-side sessions use HttpOnly, appropriately scoped SameSite cookies and CSRF protection for state-changing requests; enforce roles on the backend.
- **Pagination:** use bounded `limit` and opaque cursor or documented page/offset; return pagination metadata consistently.
- **Filtering/sorting:** allow-list supported filter and sort fields; reject unknown sort keys. Use ISO 8601 timestamps and document the business timezone (proposed Asia/Manila).
- **Idempotency:** require an idempotency key for checkout creation; store and replay the result safely under a unique constraint.
- **Money:** represent values consistently with currency and decimal precision; never trust client-computed totals.

# Phase 2.2 update

Protected API routes return HTTP 401 when unauthenticated and 403 when the active session lacks the required role. State-changing authenticated requests require the synchronizer token in `X-CSRF-Token`. Login is rate limited. Auth and user endpoints return sanitized profile objects; clients must not receive password hashes or session identifiers. See [authentication](authentication.md).

# Phase 2.3 catalog API

`/api/v1/products` and `/api/v1/categories` require an active administrator session. GET routes accept bounded `page`, `limit`, `search`, and `is_active` filters; product list also accepts `categoryId`. POST and PATCH requests require CSRF tokens. Catalog records are deactivated rather than permanently deleted. Product price values are decimal strings to preserve the database's exact `DECIMAL(14,2)` precision. Stock is returned read-only; catalog endpoints do not change inventory.

## Phase 2.4 inventory API

Administrator-only inventory endpoints provide stock/search/category/status views, movement history, and product movement history. Adjustment POSTs require a CSRF token, positive whole quantity, reason, and idempotency key. Sale, return, and void movement types are reserved for later services. See [inventory management](inventory-management.md) for payloads, status codes, and transaction behavior. Adjustments require pending migration 003 to be reviewed and applied.

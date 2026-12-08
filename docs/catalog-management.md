# Product and category management

Phase 2.3 uses the existing `products` and `categories` tables; it adds no schema migration. All catalog endpoints require an active administrator session. State-changing requests require the session CSRF token in `X-CSRF-Token`.

## Category endpoints

- `GET /api/v1/categories?page=1&limit=20&search=&is_active=1`
- `GET /api/v1/categories/:id`
- `POST /api/v1/categories` with `{ "name", "description", "isActive" }`
- `PATCH /api/v1/categories/:id` with `name` and/or `description`
- `PATCH /api/v1/categories/:id/status` with `{ "isActive": true|false }`

Names are unique. Category records are deactivated rather than deleted; existing products keep their category reference.

## Product endpoints

- `GET /api/v1/products?page=1&limit=20&search=&is_active=1&categoryId=2`
- `GET /api/v1/products/:id`
- `POST /api/v1/products`
- `PATCH /api/v1/products/:id`
- `PATCH /api/v1/products/:id/status` with `{ "isActive": true|false }`

Product create/update fields are `categoryId`, `sku`, `barcode`, `name`, `description`, `unit`, `costPrice`, `sellingPrice`, `reorderLevel`, and `imageUrl`; create also accepts `isActive`. Prices must be decimal strings with up to two fractional digits and within `DECIMAL(14,2)`. SKU values are trimmed and normalized to uppercase. SKU and non-null barcode uniqueness are enforced by the database. Responses keep prices as strings and never include internal database errors.

`stockQuantity` is returned for visibility but is never accepted as a write field. New products use the database default stock of zero. Product and category deletion is not supported; status changes preserve historical references. Product/category changes and safe before/after snapshots are written to `audit_logs` in the same transaction as the catalog update.

The administrator UI is available from **Products** and **Categories** in the sidebar. Cashiers cannot call these APIs and do not see those navigation links. Product checkout, stock adjustments, suppliers, and reports are outside this phase.

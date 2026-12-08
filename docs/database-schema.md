# Database schema

The checked-in initial migration is derived from the uploaded phpMyAdmin export `database/javapro_pos.sql` (MariaDB 10.11.16, generated 2026-12-07). The live database was verified against migration 001, both migrations are applied, and the nine application tables plus the session infrastructure table are present. Phase 2.3 uses the existing product/category schema without adding a migration.

## Expected application tables

The table names and purposes are taken from the uploaded structure export:

| Table             | Intended data                                                               |
| ----------------- | --------------------------------------------------------------------------- |
| `roles`           | Role names and descriptions                                                 |
| `users`           | User identity, role assignment, password hash, activation and timestamps    |
| `categories`      | Product category names, descriptions and activation                         |
| `products`        | SKU/barcode, descriptions, unit, cost/selling prices, stock and activation  |
| `sales`           | Transaction number, idempotency key, cashier, totals, status and timestamps |
| `sale_items`      | Historical product name/SKU and price/cost snapshots per transaction        |
| `payments`        | Payment method, paid/received/change amounts, status and timestamps         |
| `stock_movements` | Product stock changes, actor, optional sale reference and reason            |
| `audit_logs`      | Actor, action, entity, before/after values and request context              |

## Relationships

```mermaid
erDiagram
  roles ||--o{ users : assigns
  categories ||--o{ products : groups
  users ||--o{ sales : records
  sales ||--|{ sale_items : contains
  products ||--o{ sale_items : snapshots
  sales ||--o{ payments : receives
  products ||--o{ stock_movements : tracks
  users ||--o{ stock_movements : performs
  sales o|--o{ stock_movements : may_cause
  users o|--o{ audit_logs : records
```

The diagram reflects the foreign keys in the uploaded export. They use default restrictive behavior (no cascading delete actions shown), which protects referenced historical rows from normal parent deletion. Confirm the live schema before baselining. Products have an optional category; audit actor and stock movement sale references are nullable.

## Expected columns for comparison

The uploaded export supplies the following columns; types, defaults, nullability, keys and indexes are preserved in `database/migrations/001_initial_schema.sql` and checked against live metadata by `db:check` and `db:baseline`.

- `roles`: `id`, `name`, `description`, `created_at`.
- `users`: `id`, `role_id`, `first_name`, `last_name`, `username`, `email`, `password_hash`, `is_active`, `last_login_at`, `created_at`, `updated_at`.
- `categories`: `id`, `name`, `description`, `is_active`, `created_at`, `updated_at`.
- `products`: `id`, `category_id`, `sku`, `barcode`, `name`, `description`, `unit`, `cost_price`, `selling_price`, `stock_quantity`, `reorder_level`, `image_url`, `is_active`, `created_at`, `updated_at`.
- `sales`: `id`, `transaction_number`, `idempotency_key`, `user_id`, `customer_name`, `subtotal`, `discount_amount`, `tax_amount`, `total_amount`, `status`, `notes`, `sale_date`, `created_at`, `updated_at`.
- `sale_items`: `id`, `sale_id`, `product_id`, `product_name`, `product_sku`, `quantity`, `unit_price`, `unit_cost`, `discount_amount`, `line_total`, `created_at`.
- `payments`: `id`, `sale_id`, `payment_method`, `amount_paid`, `amount_received`, `change_amount`, `reference_number`, `status`, `paid_at`, `created_at`.
- `stock_movements`: `id`, `product_id`, `user_id`, `sale_id`, `movement_type`, `quantity_change`, `previous_stock`, `new_stock`, `reference_number`, `reason`, `created_at`.
- `audit_logs`: `id`, `user_id`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `description`, `ip_address`, `user_agent`, `created_at`.

## Constraints and indexes to verify

Check primary keys, compatible referenced-key types, unique role/user identifiers, unique product SKU, optional unique barcode, unique transaction number and idempotency key, indexes for foreign keys and common transaction/date searches, and nonnegative stock constraints. Check support and enforcement for each CHECK constraint on the actual MariaDB/MySQL version. Confirm decimal precision for monetary columns and historical snapshots. Do not infer any of these from intended behavior alone.

## Encoding, money and quantity

The export explicitly reports InnoDB and `utf8mb4_general_ci` for roles, users, categories, and audit logs. It omits table options for products, sales, sale items, payments, and stock movements; the project owner reported all nine live tables use InnoDB and `utf8mb4_general_ci`, so those same options are used for those five tables in the fresh-install migration. Confirm those values against the live server before baselining. Id columns are `AUTO_INCREMENT`; environment-specific next counters are omitted. Audit JSON text fields use `utf8mb4_bin` and JSON-validity checks. Monetary columns use exact `DECIMAL(14,2)` values and mysql2 decimal strings; do not convert financial values through binary floating point. Product stock quantities are unsigned integers, while movement deltas are signed integers.

## Timestamp strategy

The application connection uses UTC (`timezone: 'Z'`) and returns database date/time values as strings. The export contains both `TIMESTAMP` and `DATETIME` columns with `CURRENT_TIMESTAMP` defaults. Store API/database instants consistently in UTC; present business dates in `Asia/Manila` at the UI/reporting boundary. Do not change the server global timezone or reinterpret existing rows.

## Migration and seed management

SQL migration checksums and explicit status/apply commands are implemented in the backend. The explicit baseline compared table, column, default, index, foreign-key, check, engine, and collation metadata before writing the initial migration ledger. Migration 001 was baselined and migration 002 was applied for session storage. Seed execution remains explicit and accepts only idempotent insert files.

## Future Purchase Order Management

Purchasing is expected to add suppliers, purchase orders, purchase order items, goods receipts, and goods receipt items. Receiving should create inventory movements tied to existing products and preserve the historical sale snapshots. Exact columns and lifecycle rules belong to a later reviewed migration.

## Audit data handling

Future audit writers must filter secrets, password hashes, session tokens, payment credentials, and unnecessary personal data from old/new value snapshots. Restrict audit-log reads and define retention/access policy with the company before implementation.

# Verification update (2026-12-08)

The configured MariaDB 10.11.16 connection and full comparison of the nine application tables against migration 001 passed. The existing schema was explicitly baselined; migrations 001 and 002 are applied. Migration 002 creates the session store table. The schema validator excludes infrastructure metadata and the session table from the nine application-table comparison.

Product/category management in Phase 2.3 uses existing columns and constraints; no schema change is needed. Product stock is read-only through catalog endpoints and remains controlled by the future inventory workflows.

## Phase 2.4 inventory update

Inventory reuses `products.stock_quantity` and `stock_movements`; no applied migration was modified. Pending migration `003_inventory_idempotency.sql` adds nullable unique `stock_movements.idempotency_key` while preserving historical rows. It has not been applied. `db:check` includes the new field only after migration 003 appears in the migration ledger. Existing constraints and indexes support stock snapshots/history; the added unique index protects adjustment retries.

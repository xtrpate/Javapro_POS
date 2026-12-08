# Inventory management (Phase 2.4)

## Architecture and access

Administrator-only routes under `/api/v1/inventory` use validators, controllers, a service, and a repository. The service separates adjustment rules from HTTP and exposes `applyAdjustment(connection, input, actorId, req)` for future callers that already own a transaction. Cashiers cannot access inventory management routes; catalog endpoints remain unable to write stock. Inactive products remain available for authorized corrections and are identified as inactive. Inventory responses omit product cost and selling prices.

## Database

The existing `products` table stores unsigned integer `stock_quantity` and `reorder_level`. `stock_movements` stores product and actor foreign keys, movement enum, signed delta, previous and resulting quantities, optional reference/reason/sale id, and timestamp. Existing checks reject zero deltas and inconsistent snapshots; indexes support product/date and movement type queries.

Migration `003_inventory_idempotency.sql` adds a nullable 100-character unique key to `stock_movements`; null values preserve historical rows. **This migration is pending and has not been applied.** Adjustment requests require it. Do not use adjustment operations against the live database until an administrator reviews and applies the migration. No live schema change was made in this phase. Schema checking accounts for this field only after migration 003 is in the migration ledger.

## Movement types and rules

| Type                     | Effect               | Rule                                                                                  |
| ------------------------ | -------------------- | ------------------------------------------------------------------------------------- |
| `opening_stock`          | Increase             | Allowed only when current stock is zero.                                              |
| `stock_in`               | Increase             | Adds the positive whole-unit quantity.                                                |
| `stock_out`              | Decrease             | Cannot exceed current stock.                                                          |
| `adjustment`             | Increase or decrease | Requires explicit `direction: increase` or `decrease`.                                |
| `sale`, `return`, `void` | Reserved             | Not accepted by admin adjustment endpoint; future checkout/return services own these. |

All manual changes require a nonblank reason and idempotency key. Quantity must be a positive integer within signed movement range; resulting stock must fit unsigned 32-bit range. Movement rows are append-only here. Repeating the same key with identical actor, product, type, quantity, reason, and reference replays the original movement; reusing it for a different request returns 409. Inactive products may receive authorized corrections to preserve reconciliation; opening stock still requires zero current quantity.

## Stock status

- `OUT_OF_STOCK`: quantity is zero.
- `LOW_STOCK`: quantity is above zero and less than or equal to reorder level.
- `IN_STOCK`: quantity exceeds reorder level.

List defaults to active products; `is_active=0` selects inactive products. The same status rules power list filters and the UI.

## API

All routes require an active administrator session. POST requires `X-CSRF-Token`.

| Method/path                             | Purpose                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET /inventory`                        | Search, category, status, active flag, and pagination (`page`, `limit`, `search`, `categoryId`, `status`, `is_active`). |
| `GET /inventory/low-stock`              | Paged low stock products.                                                                                               |
| `GET /inventory/out-of-stock`           | Paged zero-stock products.                                                                                              |
| `GET /inventory/movements`              | Paged history filtered by `productId`, `movementType`, `userId`, `from`, and `to`.                                      |
| `GET /inventory/products/:id`           | One product's inventory fields.                                                                                         |
| `GET /inventory/products/:id/movements` | Product and paged movement history.                                                                                     |
| `POST /inventory/adjustments`           | Create opening, in, out, or manual adjustment movement.                                                                 |

```json
{
  "productId": 42,
  "movementType": "stock_in",
  "quantity": 10,
  "reason": "Counted delivery against approved receiving record",
  "referenceNumber": "RCV-2026-001",
  "idempotencyKey": "b31af56e-cb5e-451f-b67f-d06fe455b30b"
}
```

For `movementType: "adjustment"`, include `direction: "increase"` or `"decrease"`. Success returns `{ "success": true, "data": { "movement": ..., "duplicate": false } }`. Invalid input returns 400, missing product 404, stock/opening/idempotency conflict 409, pending schema migration 503, and unauthenticated/unauthorized requests 401/403. Movement deltas are signed and snapshots include `previousStock` and `newStock`.

## Transactions, concurrency, and audit

HTTP adjustment handling starts one transaction; `applyAdjustment` accepts that connection and never starts a nested transaction. It checks idempotency, locks the product row using `SELECT ... FOR UPDATE`, validates stock bounds, updates `products`, inserts `stock_movements`, and writes the audit event through that same connection. Any failure rolls all writes back. The row lock serializes concurrent changes to one product; the unique key arbitrates simultaneous retries. Audit actions are `OPENING_STOCK_RECORDED`, `STOCK_IN`, `STOCK_OUT`, and `STOCK_ADJUSTED`, with actor, product, movement, previous/delta/resulting quantities, and reason.

Mocked tests verify application logic only; real MariaDB transaction, locking, and rollback testing remains pending an isolated authorized database.

## Manual verification

Use an isolated environment or records explicitly approved by the developer. Do not run these steps against ordinary live products without approval.

1. Start XAMPP; run `npm run db:check` and `npm run db:status`.
2. Review migration 003; when approved, apply it with the project's explicit migration procedure and confirm applied status.
3. Run `npm run dev` and sign in as administrator.
4. Create/select an approved test product and open Inventory.
5. Record opening stock 20, stock-in 10, then stock-out 5; verify 25 remains.
6. Attempt stock-out 30; verify rejection and that stock remains 25.
7. Inspect movement history and audit logs for the snapshots.
8. Verify low-stock and out-of-stock indicators with approved test products.
9. Sign in as cashier and verify inventory access is denied.

## Limitations and future checkout

Migration 003 and live adjustment behavior are pending. Automated inventory tests use mocks; no stock was changed in the live database. The admin UI currently displays product-specific movement history. Later checkout must call the reusable service with its existing transaction, use reserved sale movement types, and avoid nested transactions. Purchasing, suppliers, checkout, and deleting movements are outside this phase.

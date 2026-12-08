# Architecture

## Technology stack

- Frontend: React, Vite, JavaScript, Tailwind CSS v4, React Router, Axios, and Lucide React.
- Backend: Node.js CommonJS, Express, mysql2 Promise API, dotenv, CORS, Helmet, Morgan, and Nodemon.
- Database: MySQL 8 with InnoDB and utf8mb4. SQL migrations are planned for Phase 2.
- Tooling: npm workspaces, Concurrently, ESLint flat config, Prettier, and EditorConfig.

## Modular monolith and request flow

The applications are separate npm workspaces in one repository. They form a modular monolith: a single backend deployment organized into business modules as those modules are implemented.

```text
React UI → REST API → Express routes → middleware → controllers → services → repositories → MySQL
```

Routes map endpoints; middleware handles cross-cutting request processing and, later, authentication/authorization/validation; controllers translate HTTP input/output; services own business workflows; repositories own parameterized SQL; validators define input rules; configuration and utilities centralize shared infrastructure. Phase 1 implements health routes only and keeps the unused planned layers ready for later code rather than adding empty scaffolding files.

## Frontend architecture

`frontend/src/features` is reserved for feature modules. Shared UI and common components live in `components`, page composition in `layouts`, route declarations in `App.jsx`, and HTTP configuration in `services/api.js`. Routes use a shared responsive sidebar/header shell. Each planned module route is an explicit placeholder, not a working business feature.

Tailwind v4 is integrated with `@tailwindcss/vite` and a CSS import; no v3-only PostCSS configuration is used. Vite binds to localhost port 5173. The API URL is set with `VITE_API_URL`.

## Backend architecture

`app.js` creates and configures Express and exports the app; `server.js` loads configuration, opens the HTTP listener, and closes the listener and pool on shutdown. `/api/v1` mounts routers. Environment validation and a reusable mysql2 pool are in `config`; health controller and routes verify service state and DB readiness. Errors use one response handler.

## Database architecture and preliminary relationships

The pool uses a bounded connection count, connection timeout, utf8mb4, UTC driver timezone, date strings, exact decimal strings, and string representations for large integers. Readiness borrows/releases a pooled connection and runs `SELECT 1`. A transaction helper acquires, commits or rolls back, and releases one pooled connection for future workflows. No schema is initialized automatically. Candidate Phase 2 tables are `roles`, `users`, `categories`, `products`, `sales`, `sale_items`, `payments`, `stock_movements`, and `audit_logs`.

Likely relationships: categories have products; users create sales and audit events; sales have sale items and payments; sale items reference products while preserving sold price; stock movements reference products and may reference a sale or adjustment actor. Keys, deletion rules, and cardinality need schema design in Phase 2.

The local XAMPP server was found listening on port 3306, but the configured runtime account could not authenticate without a supplied password. Its product/version and live schema have not been verified. The migration runner and read-only check scripts require a structure export to complete exact schema comparison, initial migration creation, and safe baseline support. See [database schema status](database-schema.md).

## Security and integrity

Use environment secrets and least-privilege DB identities. Production errors do not reveal SQL errors, credentials, or stack traces. CORS is restricted to the configured client origin, Helmet is enabled, JSON bodies are limited to 1 MB, and SQL access uses placeholders where queries are added. Future checkout must use transactions, row locking, server-side totals, idempotency keys, audit records, and appropriate cookie/CSRF controls.

## Future Purchase Order Management

Purchasing can be added as a separate backend/frontend feature using suppliers, purchase orders, purchase order items, goods receipts, and goods receipt items. Receiving should add stock through the same inventory movement model used by adjustments and sales; it should reuse product identity and avoid changing historical sales. Exact purchasing workflows are outside Phase 1.

# Phase 2.2 update

The API mounts authentication, administrator user, product, and category routes. Express sessions are persisted to MariaDB through `backend/src/config/mysqlSessionStore.js`; the session table is created by applied migration 002. The frontend uses an in-memory CSRF token and an HttpOnly cookie session. Roles are reloaded from MariaDB for authorization on each request. See [authentication](authentication.md) and [catalog management](catalog-management.md).

Catalog routes use dedicated validators, repositories, a service, controllers, and versioned routes. Catalog writes and sanitized audit snapshots share a transaction. The existing schema is reused; stock quantity remains read-only through catalog APIs. The administrator frontend has separate Products and Categories screens.

# Phase 2.4 inventory update

Inventory is administrator-only at `/api/v1/inventory`, with an admin page at `/inventory`. Its service owns stock rules and can participate in an existing transaction for future checkout use. Manual changes lock the product row and write product quantity, movement history, and audit log on one connection. Migration 003 adds idempotency storage and remains unapplied pending review; see [inventory management](inventory-management.md).

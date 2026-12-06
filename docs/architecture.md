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

The pool uses a bounded connection count, connection timeout, utf8mb4, and UTC driver timezone. Readiness borrows/releases a pooled connection and runs `SELECT 1`. No schema is initialized automatically. Candidate Phase 2 tables are `users`, `categories`, `products`, `sales`, `sale_items`, `payments`, `stock_movements`, and `audit_logs`.

Likely relationships: categories have products; users create sales and audit events; sales have sale items and payments; sale items reference products while preserving sold price; stock movements reference products and may reference a sale or adjustment actor. Keys, deletion rules, and cardinality need schema design in Phase 2.

## Security and integrity

Use environment secrets and least-privilege DB identities. Production errors do not reveal SQL errors, credentials, or stack traces. CORS is restricted to the configured client origin, Helmet is enabled, JSON bodies are limited to 1 MB, and SQL access uses placeholders where queries are added. Future checkout must use transactions, row locking, server-side totals, idempotency keys, audit records, and appropriate cookie/CSRF controls.

## Future Purchase Order Management

Purchasing can be added as a separate backend/frontend feature using suppliers, purchase orders, purchase order items, goods receipts, and goods receipt items. Receiving should add stock through the same inventory movement model used by adjustments and sales; it should reuse product identity and avoid changing historical sales. Exact purchasing workflows are outside Phase 1.

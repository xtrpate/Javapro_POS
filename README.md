# Javapro POS

A web-based point of sale foundation for **Javapro Machinery Works**. Phase 2.2 adds session authentication and administrator user APIs; Phase 2.3 adds product and category catalog management. Inventory, POS checkout, sales and reporting remain placeholders.

## Objectives and modules

Authentication and administrator user APIs are implemented, as are product and category catalog management. Point of Sale, Sales and Receipts, inventory operations, and Dashboard and Reports remain planned modules with placeholder screens.

## Technology and architecture

React/Vite/JavaScript/Tailwind v4 frontend and an Express/CommonJS backend are separate npm workspaces. The backend uses mysql2's Promise API and a reusable MySQL pool. The planned request flow is React → REST API → routes → middleware → controllers → services → repositories → MySQL. Read [architecture](docs/architecture.md) and [requirements](docs/requirements.md) for details.

## Structure

```text
frontend/                 React app, auth context, protected routes, layout, API client
backend/src/config/       Environment, MySQL pool, database session store
backend/src/routes/       Versioned health, authentication and user routes
backend/src/controllers/  HTTP health handlers
backend/src/middleware/   Not-found and error handling
database/                 Safe database setup and migration guidance
docs/                     Requirements, architecture, roadmap, API conventions
```

## Prerequisites

- Node.js 20.19+ or 22.12+ (Vite 7 requirement) and npm.
- MySQL 8 for the readiness endpoint; the API can start without a live database.
- Windows PowerShell is supported. If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd`.

## Install and configure

From this directory:

```powershell
npm install
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Edit `backend/.env` with local database settings. `DB_PASSWORD` is intentionally blank in the example and must be set if the dedicated local user has a password. Keep `.env` files private. See [database setup](database/README.md). `frontend/.env` defaults to `http://localhost:5000/api/v1`.

The backend defaults to `http://localhost:5000`; Vite uses `http://localhost:5173`. MySQL defaults to `localhost:3306`, database `javapro_pos`. The API can start with valid configuration even if MySQL is offline; readiness will return 503.

## Commands

| Command                     | Purpose                                                          |
| --------------------------- | ---------------------------------------------------------------- |
| `npm run dev`               | Start backend and frontend together                              |
| `npm run dev:frontend`      | Start only Vite                                                  |
| `npm run dev:backend`       | Start only Express with Nodemon                                  |
| `npm run build`             | Build frontend assets                                            |
| `npm run lint`              | Run ESLint                                                       |
| `npm run format`            | Format repository files with Prettier                            |
| `npm run format:check`      | Check formatting                                                 |
| `npm run db:check`          | Read-only server, table, role and FK presence checks             |
| `npm run db:status`         | Show applied/pending migration checksums                         |
| `npm run db:migrate`        | Apply reviewed migrations using the separate migration account   |
| `npm run db:baseline`       | Register an inspected existing schema after explicit review      |
| `npm run db:seed`           | Run reviewed idempotent seed SQL explicitly                      |
| `npm run user:create-admin` | Interactively create the initial administrator (after migration) |
| `npm test`                  | Run backend unit and request-boundary tests                      |

## Health checks

With the backend running:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
Invoke-RestMethod http://localhost:5000/api/v1/health/ready
```

The first checks the HTTP service and does not require MySQL. The second runs `SELECT 1` through the pool and returns `database: connected` only when successful; a database problem returns HTTP 503. The frontend header checks the basic health endpoint and reports API reachability.

For XAMPP setup, phpMyAdmin verification, separate runtime/migration users, and safe migration/baseline instructions, see [database/README.md](database/README.md). `backend/.env` accepts `DB_MIGRATION_USER` and `DB_MIGRATION_PASSWORD` separately from application credentials. The current schema has been verified and migration 001 has been baselined.

## Development status and roadmap

Phase 2.1 database verification is complete, and Phase 2.2 authentication is implemented. Phase 2.3 adds product and category management using the verified existing tables. Inventory changes, checkout, sales, and reporting remain planned. See [catalog management](docs/catalog-management.md), [authentication](docs/authentication.md), [roles and permissions](docs/roles-and-permissions.md), [development roadmap](docs/development-roadmap.md), [API conventions](docs/api-conventions.md), and [database schema](docs/database-schema.md). Company decisions on role permissions and tax/receipt rules remain pending; no BIR compliance is claimed.

## Troubleshooting

- **`npm` script blocked in PowerShell:** use `npm.cmd` (for example, `npm.cmd install`).
- **Port already in use:** stop the existing process or change `PORT`; Vite is configured for strict port 5173.
- **API status offline in browser:** confirm the backend is running, the frontend `VITE_API_URL` is correct, and `CLIENT_URL` matches the browser origin.
- **Readiness returns 503:** check MySQL service, database/user grants, and backend `.env`; health remains available independently.
- **Environment validation error:** compare `backend/.env` to `.env.example`; errors name the invalid variable without printing credentials.

## Before first commit

Review the requirements and pending company decisions, verify `.env` files remain ignored, run the available build/lint/format checks, and inspect the local changes. This setup does not initialize Git or create commits.

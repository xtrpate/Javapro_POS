# Development roadmap

## Phase 1 — Requirements and Project Setup

- Requirements documentation
- Project initialization
- Frontend setup
- Backend setup
- Database configuration
- Development environment verification

## Phase 2 — Database and Backend Development

- Complete database schema
- SQL migrations
- Authentication and authorization
- Product management API
- POS checkout API
- Sales and receipts API
- Inventory management API
- Dashboard and reporting API

## Phase 3 — Frontend and POS Implementation

- Authentication interface
- Admin dashboard
- Product management interface
- Cashier POS terminal
- Checkout interface
- Sales history
- Receipt printing
- Inventory management interface
- API integration

## Phase 4 — Testing and Deployment

- Unit, integration, and end-to-end testing
- Security and concurrent checkout testing
- User acceptance testing
- Deployment
- Backup and recovery
- Final documentation

# Phase 2.2 status (2026-12-08)

Authentication implementation, migration 002, administrator bootstrap, protected login UI, and an unauthorized-access page are in place. The developer confirmed a successful administrator login; a read-only database check confirmed an unexpired persisted session. Mocked-DB HTTP tests cover session rotation, logout, password changes, cashier authorization, user create/update/status/role/reset, duplicate rejection, generic login failures, rate limiting, and last-administrator protection. Proposed cashier/admin permissions require company confirmation.

# Phase 2.3 status (verified)

Product and category management APIs and administrator screens are implemented on the verified existing tables. The developer confirmed manual create, edit, filtering, and deactivation checks. Mocked-DB HTTP tests exercise catalog create/update/status, filters, duplicate handling, and rejection of stock mass assignment. The catalog treats prices as exact decimals, preserves records by deactivation, and leaves stock changes to inventory.

# Phase 2.4 status (implementation in progress)

Administrator inventory API, transaction-safe adjustment service, mock-backed tests, and management UI are implemented. Existing stock and movement tables are reused. Migration 003 adds a unique idempotency key and remains pending; no live stock records or schema changes were made. MariaDB transaction/concurrency behavior and manual UI workflows are pending isolated-environment verification. POS checkout remains out of scope; see [inventory management](inventory-management.md).

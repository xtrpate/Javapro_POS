# Javapro POS requirements

## Overview and objectives

Javapro POS is a planned web-based point of sale system for Javapro Machinery Works. The initial objective is to establish a secure, maintainable foundation for sales, product, inventory, and reporting workflows. This document captures proposed requirements, not confirmed company policy.

## Core modules

1. **Authentication and authorization:** Admin and Cashier sign-in, sign-out, secure password storage, sessions, role checks, and user administration.
2. **Product management:** Catalog, categories, SKU/barcode, descriptions, selling prices, availability, and activation status.
3. **Point of Sale:** Search and barcode lookup, cart and quantities, discounts, cash tender/change, checkout validation, and duplicate submission protection.
4. **Sales and receipts:** Transaction history and details, receipts and printing, cashier history, and date/transaction filters.
5. **Basic inventory:** Stock monitoring, checkout deduction, manual adjustments, low-stock alerts, movement history, and prevention of negative stock.
6. **Dashboard and reports:** Daily sales, revenue, transaction counts, best sellers, low stock, recent transactions, and performance reports.

## Functional requirements

- Provide Admin and Cashier roles with server-enforced permissions.
- Allow users to manage products and categories, and cashiers to conduct sales, subject to confirmed permissions.
- Validate prices, discounts, inventory, and payment on the server during checkout.
- Record completed sales, immutable sale item prices, payments, stock movements, and sensitive-operation audit events.
- Provide searchable transaction history and operational summaries.
- Show service health and database readiness separately.

Authentication and catalog management are now implemented in Phase 2.2 and Phase 2.3. Checkout, sales, inventory operations, and reporting remain future requirements; those screens are still placeholders.

## Non-functional requirements

- Modular monolith with distinct frontend and backend applications and clear route/controller/service/repository boundaries.
- Use parameterized SQL, least-privilege database accounts, secure password hashing, and no committed secrets.
- Use MySQL 8, InnoDB, utf8mb4, connection pooling, transactions, and exact decimal or integer-centavo monetary handling.
- Handle simultaneous checkout safely, preserve data integrity, and prevent negative stock or duplicate submissions.
- Provide useful, safe API errors without exposing secrets, SQL errors, or production stack traces.
- Support Windows development with npm, Vite, Express, and documented setup.

## Roles and proposed permissions

| Role    | Proposed access                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Admin   | User and product administration, inventory adjustments, settings, reports, and sales visibility. Exact limits require confirmation. |
| Cashier | POS checkout and appropriate own-shift or transaction views. Refund, discount, and override permissions require confirmation.       |

Authorization must be enforced by backend middleware/services, not by hiding frontend links.

## Proposed business rules

- Currency: Philippine Peso (PHP). Business timezone: Asia/Manila.
- Cash is the initial proposed payment method.
- Server-calculated prices and totals are authoritative; use exact decimal handling or integer centavos.
- Checkout validates stock and uses a MySQL transaction with appropriate row locks.
- Idempotency keys prevent duplicate checkout processing. Failures roll back all associated writes.
- Successful sales create stock movement records; historical sale prices remain fixed.
- Completed sales are retained. Referenced products are deactivated instead of deleted.
- Sensitive operations are audited. Passwords are securely hashed; authentication uses secure HttpOnly cookies and suitable CSRF protection when implemented.
- SQL statements are parameterized. Secrets are excluded from version control.

All rules are proposals that the company must confirm. No BIR compliance is asserted.

## Scope and limitations

Phase 1 covers requirements, project initialization, configuration, documentation, basic route placeholders, server health, and database connectivity configuration. It does not implement production authentication, catalog CRUD, checkout, inventory transactions, reporting, receipts, or a complete schema. Purchase orders, supplier management, online payment integration, advanced inventory, and delivery management are outside the initial six modules, though future integration is anticipated.

## Company requirements requiring confirmation

- Actual products, categories, and SKU/barcode conventions.
- Accepted payment methods and discount policies.
- VAT/tax requirements and official invoice/receipt requirements, including applicable BIR requirements.
- Existing inventory records and machinery serial-number tracking needs.
- Walk-in sales versus machine orders requiring deposits or later fulfillment.
- Number of simultaneous cashiers and detailed role permissions.
- Deployment/hosting environment and data backup/recovery requirements.

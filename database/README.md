# XAMPP database setup and migration operations

## Current verification state

The live server is MariaDB 10.11.16 on `127.0.0.1:3306`. Runtime and migration account connections now succeed using credentials configured privately in `backend/.env`. The nine application tables and both required roles were compared against the initial migration and matched. Migration 001 has been explicitly baselined in `schema_migrations`; this metadata-only change did not alter application tables or records. No root login or seed was performed.

The uploaded dump omits explicit engine/collation clauses for products, sales, sale items, payments, and stock movements. The initial migration uses InnoDB and `utf8mb4_general_ci` for these tables based on the project owner's stated phpMyAdmin table properties; baseline verification will check them before writing migration metadata. Do not apply the uploaded dump directly to the existing database.

## XAMPP and phpMyAdmin

1. Open XAMPP Control Panel and start its **MySQL** module. The checked local port was 3306; confirm the control panel's port if this machine's XAMPP configuration differs.
2. Open `http://localhost/phpmyadmin` and select `javapro_pos`. Confirm the server version in phpMyAdmin's home panel or with `SELECT VERSION(), @@version_comment, DATABASE();`.
3. The database already exists in this workspace's intended setup. Do not recreate, drop, or reset it. `setup.sql` is for a fresh, empty development database only and uses MySQL/MariaDB compatible `utf8mb4`/`utf8mb4_general_ci` defaults; review the server's available collations before using it.

## Database accounts

Create accounts manually in phpMyAdmin only after confirming the desired host part and a locally chosen secret. Do not paste the password into a terminal command or commit it.

Example least-privilege runtime grants (adjust the host account to match the connection source):

```sql
CREATE USER 'javapro_app'@'127.0.0.1' IDENTIFIED BY '<choose-a-local-secret>';
GRANT SELECT, INSERT, UPDATE ON javapro_pos.* TO 'javapro_app'@'127.0.0.1';
```

Do not give the runtime account global privileges, `GRANT OPTION`, `DROP`, or administrative access. The app currently only reads during readiness checks; future feature-specific grants should be reviewed and narrowed accordingly. Do not grant DELETE for sales history without an explicitly approved retention design.

Use a separate migration account and secret. Grant only the schema and metadata operations actually required for reviewed migrations (for example `CREATE`, `ALTER`, `INDEX`, `REFERENCES`, `SELECT`, `INSERT`, and `UPDATE` on `javapro_pos.*`). The migration scripts never use the runtime pool and do not request `DROP` or `GRANT OPTION`. Seed execution also uses this account until a separate seed privilege policy is designed.

## Environment

`backend/.env` is local and ignored by Git. It contains `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=javapro_app`, blank `DB_PASSWORD`, `DB_NAME=javapro_pos`, and empty migration credentials. Set the actual password values locally without sharing them. `frontend/.env` contains only `VITE_API_URL=http://localhost:5000/api/v1`; database credentials never belong in frontend variables.

## Checks and safe workflow

- `npm run db:check` is read-only. It reports server/version, selected database, table inventory, role presence, expected foreign keys, and a detailed comparison to the initial migration.
- `npm run db:status` reads migration checksums. The verified local database reports both migrations applied and none pending.
- `npm run db:baseline` is explicit. It compares the live tables, columns, defaults, indexes, foreign keys, checks, engines, and collations to the migration, verifies both roles, and only then records the baseline. It was run successfully for migration 001 after review.
- `npm run db:migrate` requires `DB_MIGRATION_USER` and `DB_MIGRATION_PASSWORD`. Multiple statements are enabled only on the dedicated local migration connection. It refuses the initial migration if application tables already exist; use explicit baseline only after the comparison passes.
- `npm run db:seed` requires the migration account and uses the idempotent default-role seed. It has not been run.

Before schema changes, make a phpMyAdmin or `mysqldump --no-data` structure export for review and a separate full backup using the approved local backup process. Do not test migrations against the existing database. Use an already authorized isolated test schema if one is available; do not create or delete a test database without explicit authorization.

## Troubleshooting

- **Connection refused:** start XAMPP MySQL and confirm its configured port; verify with `Test-NetConnection 127.0.0.1 -Port 3306`.
- **Access denied:** verify account name, host part, and password. A MySQL account at `localhost` may not match `127.0.0.1`; do not switch the app to root.
- **Unknown database:** confirm `javapro_pos` is selected in phpMyAdmin and `DB_NAME` matches.
- **Collation/DDL error:** check the actual MySQL/MariaDB version and supported collations before preparing a migration; do not normalize existing tables silently.
- **Migration checksum mismatch or partial DDL:** stop, inspect the schema and migration history, back up, and prepare a corrective migration. MySQL/MariaDB DDL can implicitly commit, so rollback is not guaranteed.

# Authentication migration update

Migration `002_authentication_sessions.sql` has been reviewed and applied. The developer created the first administrator through `npm run user:create-admin` and confirmed a successful login. A read-only check found an unexpired authenticated session for that account. Database verification still compares the nine application tables against migration 001 and treats `sessions` as infrastructure.

After migration 002, the runtime account requires `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on the `sessions` table for persistence, expiry cleanup, logout and revocation. User and audit operations also require the corresponding scoped `SELECT`/`INSERT`/`UPDATE` privileges on `users` and `audit_logs`. Have the database administrator grant only the needed table-scoped privileges for the correct MariaDB account host; do not broaden privileges globally.

Catalog management uses the existing `categories` and `products` tables and requires scoped `SELECT`, `INSERT`, and `UPDATE` privileges on those tables plus `INSERT` on `audit_logs`. No catalog migration is required. Product endpoints intentionally do not write stock quantities; inventory adjustments belong to a later reviewed phase.

# Database setup

This foundation targets MySQL 8. No application tables are created yet; schema design and versioned SQL migrations belong to Phase 2.

1. Install MySQL 8 and start the local MySQL service.
2. Connect with an administrator account and review `setup.sql`. It only creates the named database if it does not exist; it does not drop or alter existing objects.
3. Create a dedicated development account with a strong local password, for example:

   ```sql
   CREATE USER 'javapro_app'@'localhost' IDENTIFIED BY 'choose-a-local-secret';
   GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON javapro_pos.* TO 'javapro_app'@'localhost';
   ```

   Keep schema migration privileges separate from runtime privileges where practical. Grant DDL privileges to a separate migration user only when migrations are introduced.

4. Copy `backend/.env.example` to `backend/.env` and fill in the local DB credentials. Never commit `.env` files.
5. Start the backend and request `GET http://localhost:5000/api/v1/health/ready`. It returns `connected` only when a pooled database connection can run `SELECT 1`; otherwise it returns 503.
6. Future migration files will live in `database/migrations`. Apply them with an explicitly chosen migration tool/process after review; no migrations run automatically in this foundation.

The application does not use MySQL root credentials and does not create or modify a database automatically.

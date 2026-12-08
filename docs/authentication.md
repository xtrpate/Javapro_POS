# Authentication and sessions

Javapro POS uses Express sessions, a MariaDB-backed `sessions` table and an HttpOnly cookie. Passwords are stored as bcrypt hashes with a configurable work factor (`BCRYPT_ROUNDS`, default 12). Passwords must contain at least 12 characters and no more than bcrypt's 72 UTF-8 byte input limit. Password changes and administrator resets revoke the user's stored sessions.

The session cookie uses the configured name, `SameSite=Strict`, `Path=/`, and `HttpOnly`; `Secure` is enabled in production. The sliding inactivity timeout defaults to 8 hours and the absolute application timeout to 12 hours. Supply a random `SESSION_SECRET` of at least 32 bytes. The frontend keeps the CSRF token in memory and sends it in `X-CSRF-Token`; authentication mutations are protected with synchronizer tokens. CORS is limited to `CLIENT_URL` and allows credentials.

## Endpoints

- `GET /api/v1/auth/csrf` obtains an initial CSRF token.
- `POST /api/v1/auth/login` authenticates and regenerates the session identifier.
- `POST /api/v1/auth/logout` revokes the session and clears its cookie.
- `GET /api/v1/auth/me` returns the active account and a refreshed CSRF token.
- `PATCH /api/v1/auth/change-password` verifies the current password and logs out all sessions.
- `/api/v1/users` supports administrator-only list, read, create, profile update, activation, role change, and password reset operations.

Each authenticated request reloads active status and role from MariaDB. Auth events are recorded in `audit_logs`; passwords, hashes, CSRF values and session identifiers are excluded. Login attempts are rate limited. User writes use parameterized SQL and strict request schemas. No user deletion or email reset flow is provided.

## Initial administrator and local setup

Review `database/migrations/002_authentication_sessions.sql`, back up the database, and explicitly apply it with `npm run db:migrate`. Then run `npm run user:create-admin` in an interactive terminal. The command prompts for names, username, optional email and a hidden password with confirmation. It refuses when an administrator already exists; it never seeds a default credential.

Use `npm run dev`, open `/login`, and sign in. The local sessions migration has been applied and the developer confirmed a successful administrator login; an unexpired session was observed in MariaDB. Automated tests use a mocked database for HTTP flows and do not create or alter live accounts. They cover session rotation/logout, password change, cashier authorization, user creation/duplicate handling, and last-administrator protection. Live authenticated database operations and browser logout/password-change checks remain pending; use an explicitly authorized isolated database for any integration tests that write records.

## Deployment

Serve the application over HTTPS in production, set a unique strong session secret, set an exact trusted frontend origin, and keep database credentials in the ignored local environment file or secret manager. Review proxy and secure-cookie settings when deploying behind TLS termination. Administrator/cashier permissions are provisional and require company confirmation before production use.

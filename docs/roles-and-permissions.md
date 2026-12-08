# Roles and permissions

The backend reads the current role on each request. The frontend route guards and filtered navigation improve usability but are not an authorization boundary.

| Capability                                         |  Administrator |        Cashier |
| -------------------------------------------------- | -------------: | -------------: |
| Product and category catalog management            |          Allow |           Deny |
| Dashboard, inventory, settings                     | Proposed allow |           Deny |
| POS and permitted sales views                      | Proposed allow | Proposed allow |
| User list/create/update/status/role/password reset |          Allow |           Deny |
| Own profile and password change                    |          Allow |          Allow |
| Logout                                             |          Allow |          Allow |

`/api/v1/users`, `/api/v1/products`, and `/api/v1/categories` require an active `admin` session. Mutations also require a CSRF token. `/api/v1/auth/me` and `/api/v1/auth/change-password` require authentication; login is rate limited. Protected frontend routes send authenticated users without access to `/unauthorized`. Inventory, POS, sales, and reports remain placeholders and need server-side role checks when implemented.

These permissions are preliminary. Javapro Machinery Works must confirm cashier access to sales history, receipt retention/printing, inventory adjustments, reports, audit logs, and settings before the corresponding modules are built. Permission expansion can later use explicit capabilities if role requirements grow.

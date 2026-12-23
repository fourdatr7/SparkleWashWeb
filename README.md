# SparkleWashWeb

A partial Next.js and PostGIS scaffold for centralized vehicle-wash operations. See [architecture and API contracts](docs/architecture.md), [SQL migration](db/001_schema.sql), and [fare and slot services](src/services). There is no partner portal.

## Local demo

1. Install Node.js 20+ and PostgreSQL with PostGIS and btree_gist available. Create an empty database, then run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_schema.sql` (set the connection string for your shell first). The migration is intended for a fresh database.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, two different random secrets of at least 32 bytes, `NEXT_PUBLIC_APP_URL` to your exact browser origin, and demo credentials. The seed requires a password of at least 12 characters.
3. Run `npm install`, `npm run seed`, and `npm run dev`. Visit http://localhost:3000/admin/login. The form defaults to the example credentials; enter your configured credentials if different. Re-running the seed does not reset an existing demo password.

On Windows PowerShell, `npm.cmd` can be used if script execution policy blocks `npm.ps1`. The sample credentials and prefilled form are for local development only. Do not expose this demo login publicly: rate limiting, MFA, CSRF hardening, session revocation, and other production controls are not implemented.

`npm test` runs the pure fare and slot tests. Middleware verifies the session token as a routing guard; server-side admin layouts also query current roles. The admin pages are placeholders. Mobile JWT/refresh authentication, booking and payment APIs, dispatch, provider integrations, database authorization policies, the notification worker, and production migrations are not implemented. The slot helper only filters supplied intervals; it is not the full area capacity engine and must not be used as a reservation guarantee.

### Local PostgreSQL with Docker

Install and start Docker Desktop, then run `docker compose up -d` from this directory. Copy `.env.example` to `.env` and replace both JWT secret values with different random values. Wait until the database is healthy, then initialize the fresh database with:

```powershell
Get-Content -Raw db/001_schema.sql | docker compose exec -T db psql -U postgres -d sparklewash -v ON_ERROR_STOP=1
npm.cmd run seed
npm.cmd run dev
```

Restart the Next.js server after creating or changing `.env`. The migration is for a fresh database and must not be run a second time; `npm.cmd run seed` is safe to repeat. The Compose password is for local use only. If port 5432 is occupied, configure another host port and update `DATABASE_URL`. Existing PostgreSQL installations can be used instead if PostGIS and btree_gist are installed and the connection string matches.

### Native PostgreSQL on Windows (no Docker)

1. Install PostgreSQL for Windows, including pgAdmin and Stack Builder, from https://www.postgresql.org/download/windows/. Remember the `postgres` account password and port you choose.
2. Open Stack Builder, select that PostgreSQL installation, and install the PostGIS package under Spatial Extensions. Restart the PostgreSQL service if the installer requests it.
3. Open pgAdmin, connect to your local server, and create an empty database named `sparklewash`. Open its Query Tool, load `db/001_schema.sql`, and execute it once. The database user needs permission to create the required extensions.
4. Edit `.env`: set `DATABASE_URL` to the real PostgreSQL username, password, host, port and database. Percent-encode special characters in the username or password when placing them in a URL. Restart the Next.js server after changes.
5. From the project directory, run `npm.cmd run seed`, then `npm.cmd run dev`. Sign in using the `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` in `.env`.

If the schema reports that the PostGIS extension is unavailable, ensure Stack Builder installed PostGIS for the same PostgreSQL major version as the running server. The seed is repeatable; the schema migration is intended for a fresh database only.

Partner documents are stored as database bytes for the local demo. This is manual admin review, not verification against Aadhaar or PAN authorities. Before using real identity documents, implement appropriate legal and consent controls, masked Aadhaar handling, encryption at rest and key management, restricted backups, retention/deletion, upload scanning, access monitoring, and a production security review. Do not upload real identity documents to this demo.

## Mobile app integration status

The React Native app in `E:\project\SparkleWash` is currently a local-state prototype; its OTP, prices, booking progression, wallet and payments are demos. The first live backend slice is a service catalog: `/admin/services` creates or edits priced services, `GET /api/v1/mobile/services` lists active priced services in INR minor units, and `GET /api/v1/mobile/service-areas/resolve?lat=12.98&lng=77.6` resolves coordinates against PostGIS. Existing unpriced services are excluded until an admin sets their price. A successful response is `{data:{services:[{id,name,description,duration_min,waterless,price_minor,currency}]},request_id}`. Service area lookup returns `{data:{area:{id,name,city,tier,waterless_only}},request_id}` or a 404/409 error.

These endpoints are not yet called by the mobile application. Real customer OTP delivery and verification, refresh-token authentication, subscriptions, saved addresses, bookings, fare quotes, dispatch, payments, notifications and mobile integration remain to be implemented. Do not use the prototype's simulated OTP or payment results as real verification. Apply the additive migration with `npm run db:migrate:mobile` after the initial schema.

## Staff and admin access

After the initial schema, run `npm run db:migrate:staff`. A super admin can open **Staff & access** to create, edit or disable staff and sub-admin accounts and assign partner read/write, document review, and service read/write permissions. Staff and sub-admin are labels; both receive only their explicit permissions. Existing Ops Managers retain partner and service permissions, and super admins have full access. Only super admins can manage staff. These permissions cover the implemented partner and service endpoints; placeholder features do not yet have full access controls or APIs.

All admins can edit their own name, email and password under **My profile** with their current password. Profile changes and staff access changes revoke that account's existing admin sessions; sign-out also revokes all admin sessions for that account. Audit entries record account and permission changes without storing passwords. The current local authentication still requires production hardening, including MFA and distributed login rate limiting, before public deployment.

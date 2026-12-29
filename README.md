# Auth Service

A centralized FastAPI identity API with a React/Vite account portal branded as Vaults. The service owns users, password verification, JWT issuance, cookie authentication, token revocation, and basic account administration.

The current application implements direct credential login. OAuth 2.1-style authorization-code and rate-limit service modules are present, but they are not connected to HTTP routes yet. There are no `/api/v1/oauth/*` endpoints or browser PKCE helper in this checkout.

For a detailed repository and runtime map, see [`APP_STRUCTURE_BLUEPRINT.md`](APP_STRUCTURE_BLUEPRINT.md).

## Architecture

- **Frontend:** React 19, JavaScript/JSX, Vite 8, React Router 7, Tailwind CSS 4, and Axios.
- **API:** Python 3.14 and FastAPI on container port `8000`.
- **Database:** PostgreSQL 17 with SQLAlchemy 2 and Alembic.
- **Cache:** Redis 7.4 for the revoked-token cache.
- **Authentication:** HS256 JWTs, `pwdlib` password hashing, and an HttpOnly browser cookie.
- **Runtime:** Docker Compose publishes the frontend on `5175` by default (override with `VAULTS_FRONTEND_PORT`), API on `8002`, and PostgreSQL on `5434`.

The browser calls the API URL configured by `VITE_AUTH_SERVICE_BACKEND_URL` with credentials enabled. The API uses an explicit, credentialed CORS allowlist loaded from `auth.allowed_origins`.

## Configure

Prerequisites: Docker Engine and Docker Compose v2.

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Replace both database-password placeholders in the root environment file. Keep
`POSTGRES_APP_USER`, `POSTGRES_APP_PASSWORD`, and `POSTGRES_APP_DB` synchronized
with the username, password, and database in the backend `DATABASE_URL`. Replace
the signing-secret placeholder before using the service outside local
development. The frontend template points to the locally published API at
`http://localhost:8002`.

The tracked examples contain OAuth timeout and rate-limit placeholders reserved for the unfinished authorization-code flow; no active route consumes them. Values prefixed with `VITE_` are public and must never contain secrets.

On the first startup of an empty PostgreSQL data volume, Compose mounts
`postgres/init-db.sh` into the image initialization directory. The script
ensures the configured database role and database exist, creates the `auth`
schema, and assigns ownership to that role. PostgreSQL initialization scripts
do not run again for an existing data volume.

Compose also runs the script through the one-shot `postgres-init` service on
every startup. That service reads the application role, password, and database
from the backend `DATABASE_URL`, reconciles the role password, and must finish
successfully before the API runs migrations. This keeps existing data volumes
compatible when application database credentials change.

The API image entrypoint runs `alembic upgrade head` before starting Uvicorn.
This applies pending migrations during every API deployment, whether the image
is started through Compose or by another container runtime.

The production frontend image builds the Vite bundle during the image build and
serves the resulting files with Nginx. Set the public
`VITE_AUTH_SERVICE_BACKEND_URL` build argument to the API URL used by the
deployed browser; the GitHub Actions repository or environment variable
`VITE_AUTH_SERVICE_BACKEND_URL` should be set to `https://auth.johnmgrubbs.io`; the
workflow fallback uses that same live API URL.
The frontend Dockerfile accepts this build argument before Vite bundles the app.
From the repository root, run `bash tests/verify_frontend_image_config.sh` to
confirm the built image includes the configured API URL. CI runs this check
before publishing images.

The GitHub deployment workflow runs the backend test suite and frontend lint and
build checks before publishing images. Each deployment writes a PostgreSQL
backup under `SERVER_APP_DIR/backups`, records the running application images,
and restores those images if the new API or frontend fails health checks. A
database backup is retained for recovery; migrations are not automatically
rolled back.

## Run

```bash
docker compose config --quiet
docker compose build
docker compose up -d
docker compose ps
```

- Vaults frontend: <http://localhost:5175> (or the port configured by `VAULTS_FRONTEND_PORT`)
- API docs: <http://localhost:8002/docs>
- Health: <http://localhost:8002/api/v1/health>
- PostgreSQL: `localhost:5434`

Stop without deleting data:

```bash
docker compose down
```

`docker compose down -v` is destructive and removes database/cache volumes.

## Authentication Behavior

Vault browser authentication is isolated below `/api/v1/vault/auth`. Login sets
the JWT in the cookie named by `COOKIE_KEY`; the response returns only the
username. The cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, and uses the
configured access-token lifetime. Vault registration validates and hashes the
password before creating the account.

Other applications use `/api/v1/auth`. Login returns the user ID, username,
admin flag, and token in JSON. Authenticated application calls send that token
through either the legacy custom `token` header or `Authorization: Bearer`.
Vault frontend code does not call this namespace.

Both logout routes store the JWT ID (`jti`) in PostgreSQL and Redis. Vault
logout also deletes its browser cookie. Active user profiles are cached in
Redis for five minutes and invalidated by account-administration changes.
Revocation checks PostgreSQL when Redis has no cached entry, so a Redis restart
does not restore a revoked token.

Successful Vault and application logins also create a row in `auth.login_logs`.
The row contains the user ID, login time, request ID, login route type, and a
validated `Origin` when one is supplied. The origin identifies the
calling application for reporting; server-to-server callers that omit it are
recorded with no application origin. The table does not contain passwords,
cookies, or raw JWTs. New sign-ins also store the JWT ID and expiry so the
account portal can end active application sessions. Earlier login rows remain
visible as history but have no revocable token ID. `Origin` is request
metadata, not proof of application identity, and is never used for authorization.

The Vault account portal stores editable display name, first and last name,
pronouns, birthday, city, country, bio, website, phone number, location, job title, organization, time zone,
preferred language (English or Spanish), and theme (dark, light, or system) in
`auth.user_profiles`. Language controls the document locale and date formatting;
portal interface text remains English. The system theme follows the device's
color setting. Private profile photos are stored in `auth.user_profile_photos` and
accept PNG, JPEG, or WebP files up to 2 MB. Changing an email address or password
requires the current password. The Apps screen lists
real application sign-ins grouped by supplied origin; ending sessions revokes
their active Vaults tokens. It does not delete data held by an application or
prevent a new sign-in with valid credentials. Two-factor setup and cross-app
data permissions are not part of the current service contract.

Authentication activity is recorded in `auth.auth_events`. It tracks successful
and failed sign-ins, authenticated token use, logout, and successful Vault
registration with request ID, route, method, timestamp, IP address, and user
agent metadata. Tokens and email addresses are stored only as SHA-256
fingerprints; passwords, cookies, and raw JWTs are never written to the table.

Credentialed CORS is restricted to the active origins in `auth.allowed_origins`.
The migrations seed the approved browser origins:
`vaults.johnmgrubbs.io`, `watchtower.johnmgrubbs.io`, and
`scrappy.johnmgrubbs.io`, while retaining the existing `d*` staging origins.
Database changes take effect on the next API startup. Credentialed requests
keep `allow_credentials` enabled and support `GET`, `POST`, `PUT`, `PATCH`,
`DELETE`, and `OPTIONS` with the frontend's `Accept`, `Authorization`,
`Content-Type`, `Origin`, `X-Requested-With`, and `token` headers. Wildcard,
invalid, and API-only origins are not accepted as browser origins.

## API Snapshot

All application routes are mounted below `/api/v1`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health`, `/health/ready`, `/health/live` | Process status, dependency-aware readiness, and liveness timestamp. |
| `POST` | `/vault/auth/register` | Register a Vault account. |
| `POST` | `/vault/auth/login` | Validate credentials and set the Vault session cookie. |
| `GET` | `/vault/auth/me`, `/vault/auth/token-check`, `/vault/auth/is-admin` | Read or validate the cookie-authenticated Vault session. |
| `POST` | `/vault/auth/logout` | Revoke the Vault session and delete its cookie. |
| `GET`, `PATCH` | `/vault/account` | Read or update the cookie-authenticated account profile. |
| `GET`, `PUT`, `DELETE` | `/vault/account/photo` | Read, upload, or remove the authenticated user's private profile photo. |
| `POST` | `/vault/account/password` | Change the password after verifying the current password. |
| `GET` | `/vault/account/apps` | List this user's application sign-ins and active session counts. |
| `POST` | `/vault/account/apps/disconnect` | Revoke this user's active tokens for one recorded origin. |
| `POST` | `/auth/login` | Validate application credentials and return the token response. |
| `GET`, `POST` | `/auth/me` | Return the application user from a token header. |
| `GET` | `/auth/token-check`, `/auth/is-admin` | Validate the application token. |
| `POST` | `/auth/logout` | Revoke the application token; safe to retry. |
| `POST` | `/auth/blacklist` | Explicitly revoke the application token; safe to retry. |
| `POST` | `/users/create` | Register a user after password validation and hashing. |
| `DELETE` | `/users/delete` | Delete a user by email after the handler's admin check. |
| `POST` | `/users/deactivate` | Mark the current user inactive. |
| `POST` | `/users/make-admin` | Grant admin status after the handler's admin check. |

FastAPI exposes the generated request and response schemas at `/docs`.

## Tests

```bash
(cd backend && python -m pip install -r requirements.txt -r requirements-test.txt)
(cd backend && DATABASE_URL='postgresql+asyncpg://test:test@localhost/test' \
  REDIS_URL='redis://localhost:6379/0' \
  SECRET_KEY='test-only-signing-key-longer-than-thirty-two-bytes' \
  COOKIE_KEY='test-session' \
  python -m coverage run -m unittest discover -s tests -p 'test_*.py' && python -m coverage report)
(cd frontend && npm ci && npm run test:coverage && npm run lint && npm run build)
```

The backend suite includes HTTP auth journeys, object validation, account administration,
cache behavior, and existing regression tests. Its coverage gate is above 80% for active
API code; the unmounted OAuth scaffolding is excluded. The frontend suite checks API
wrappers, session state, forms, protected navigation, profile editing, and app sessions.
All four frontend coverage metrics must exceed 80%.

The browser test uses its own temporary PostgreSQL database, Redis instance, and API on
port `18002`. It starts a Vite browser server on port `15175` and leaves the normal Vaults
Compose project untouched. Run it with:

```bash
docker compose -f docker-compose.e2e.yml up -d --build --wait
(cd frontend && npm run test:e2e)
docker compose -f docker-compose.e2e.yml down
```

## Current Limitations

- `backend/services/authorization_codes.py` and `backend/services/login_rate_limit.py` are scaffolding only. They are not mounted by `backend/api/v1/api.py`, and the authorization-code module imports a missing `core.oauth` module.
- OAuth client, expiry, and login-rate configuration is not used by an active flow.
- Application attribution uses the caller-supplied `Origin` header. Sign-ins
  without it are shown as unattributed, and pre-session-tracking sign-ins have
  no token ID to revoke.

These are implementation notes, not supported integration contracts. Add behavioral tests before changing or completing the flows.

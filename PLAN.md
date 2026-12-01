# Vaults reliability, CORS, and frontend modernization plan

## Objective

Make the Vaults service reliable in production, restrict browser access to the
approved origins, keep both authentication namespaces usable, and give the
React account portal a consistent, modern Tailwind-based visual system.

The approved browser origins are:

- `https://dvaults.johnmgrubbs.io`
- `https://dwatchtower.johnmgrubbs.io`
- `https://dscrappy.johnmgrubbs.io`
- `https://ddd-backend.johnmgrubbs.io`

The allowlist applies to both `/api/v1/vault/auth/*` and `/api/v1/auth/*`.
CORS controls browser origins; server-to-server callers do not need CORS.

## API compatibility requirement

All endpoints currently used by connected applications to log in, validate
sessions, read user profiles, and log out must remain available with their
existing paths, methods, authentication headers, response shapes, and status
semantics. In particular, the legacy `/api/v1/auth/*` contract must not be
silently replaced while improving the Vault browser flow.

If an updated application requires an incompatible request, response, or
authentication contract, create a new versioned endpoint namespace first (for
example, `/api/v2/auth/*`). Keep the existing version operational until every
dependent application has migrated and the deprecation/removal is explicitly
approved and documented.

Every v2 endpoint must itself be backward-compatible with the established
application contract by default: accept the existing credential/header forms,
preserve existing required fields and meanings, and retain compatible response
fields and status behavior. New capabilities should be additive and optional.
If a v2 behavior cannot preserve compatibility, document the difference, add
explicit contract tests and migration guidance, and require an intentional
client opt-in rather than changing behavior implicitly.

## Initial findings (baseline)

- `backend/main.py` currently hardcodes `allow_origins=["*"]`.
- `backend/core/config.py` does not currently expose `CORS_ORIGINS` as a
  setting, so the environment value is not used by the middleware.
- Credentialed requests cannot safely rely on a wildcard origin. Browser
  preflight behavior can reject `*` when credentials are enabled.
- The existing CORS regression tests expect an `_cors_origins()` parser that is
  not currently present.
- The API reads `backend/.env` through Compose; the root `.env` is used mainly
  for Compose interpolation and does not automatically configure the API.
- Compose now uses a configurable frontend port, defaulting to `5175`, so it
  does not collide with other local applications.
- `/api/v1/health/ready` now verifies PostgreSQL and Redis.
- The API Compose command runs Uvicorn without `--reload`; production serves
  the frontend bundle from Nginx, while local source checks still use Vite.
- The backend contains direct login/profile `print()` calls that expose user
  email addresses in logs.
- Frontend styling mixes older gray/purple scaffold styles with newer dark
  dashboard styles. `App.css` is unused, while `index.css` still contains
  Vite scaffold rules.
- Frontend dependencies are lockfile-pinned and the production image uses
  deterministic `npm ci`.

## Workstreams

Status markers: `[ ]` not started, `[-]` in progress, `[x]` complete, and
`[!]` blocked or requiring a follow-up decision. Update these markers and the
verification notes as implementation proceeds.

### 1. Baseline and safeguards — [x]

- Preserve existing user changes and never copy values from secret `.env`
  files into tracked files or logs.
- Run `docker compose config --quiet`.
- Establish backend test, frontend lint, and frontend build baselines.
- Keep changes scoped and add behavioral tests before changing runtime
  behavior.

### 2. Database-backed CORS allowlist — [x]

- Add a required `cors_origins` setting to `backend/core/config.py`.
- Parse comma-separated values with whitespace trimming.
- Support JSON-array values for deployment systems that serialize lists.
- Reject malformed values and non-string entries at startup.
- Configure `CORSMiddleware` from the parsed list; remove the wildcard.
- Keep credentialed cookies enabled and use explicit methods/headers.
- Persist the four approved origins in PostgreSQL and load them during API
  startup so origin changes can be managed as data rather than requiring code
  or environment changes. Seed the initial rows through an Alembic migration
  and fail closed if the stored list is missing or invalid.
- Add tests for allowed origins, credentialed preflight, disallowed origins,
  whitespace, JSON arrays, and the absence of wildcard configuration.
- Add migration and startup tests proving the database origin list is validated
  and used by the middleware.
- Add route-contract regression tests proving existing application login,
  token validation, profile, and logout endpoints remain unchanged.

### 3. Backend reliability and observability — [x]

- Keep `/health/live` process-only.
- Make `/health/ready` probe PostgreSQL and Redis and return a failure status
  when either dependency is unavailable.
- Dispose the SQLAlchemy engine during shutdown and review pool pre-ping and
  timeout settings.
- Make Redis lifecycle handling idempotent and failure-aware.
- Preserve or validate request IDs consistently.
- Replace direct `print()` calls with structured, non-sensitive logging.
- Ensure dependency outages produce controlled responses rather than accidental
  unhandled exceptions.

### 4. Compose and container stability — [x]

- Separate development and production startup commands, removing `--reload`
  from production.
- Use `npm ci`, lint, and a production build in the frontend image, then serve
  the generated bundle from Nginx.
- Add useful API and frontend health checks.
- Make frontend startup depend on API health where appropriate.
- Keep the documented `5175` frontend port configurable through
  `VAULTS_FRONTEND_PORT` for hosts where another service already uses it.
- Verify that a database origin update is picked up on the next API startup.
- Review migrations, restart policies, and graceful shutdown behavior.
- Run backend tests and frontend lint/build in GitHub Actions before publishing
  images.

### 5. Frontend authentication and runtime stability — [x]

- Validate `VITE_AUTH_SERVICE_BACKEND_URL` at startup and provide a clear
  configuration error when it is missing or malformed.
- Preserve `withCredentials: true` and verify secure cookie behavior across the
  HTTPS subdomains.
- Improve loading, timeout, network-error, and session-expiration handling.
- Prevent stale profile updates and clean up in-flight requests.
- Ensure logout clears local state even when the API is unavailable.
- Add a top-level error boundary and improve mobile/keyboard navigation.
- Verify that frontend routes and API paths remain aligned with the active
  `/api/v1/vault/auth` contract.
- Treat any connected-application API change as additive and versioned; do not
  break existing application callers to support the refreshed frontend.

### 6. Tailwind visual modernization — [x]

- Treat Tailwind 4 as the existing styling foundation; this is a design-system
  refresh, not an unnecessary dependency migration.
- Replace Vite scaffold rules in `frontend/src/index.css` with shared design
  tokens for neutral surfaces, text, borders, semantic states, and one
  restrained accent.
- Remove or retire unused `App.css` styles.
- Reduce excessive gradients, glow effects, oversized type, rounded shapes, and
  hover scaling to create a calmer product UI.
- Refactor the navigation into a responsive accessible header.
- Bring authentication, About, Home, profile, applications, unauthorized, and
  not-found screens into one visual system.
- Preserve clear labels for mock or disabled controls.
- Add consistent focus-visible states, contrast checks, and reduced-motion
  behavior.

### 7. Verification and rollout — [x]

Backend checks:

```bash
docker compose run --rm --no-deps api python -m unittest discover -s tests -p 'test_*.py'
```

Frontend checks:

```bash
(cd frontend && npm ci && npm run lint && npm run build)
```

Runtime checks:

```bash
docker compose config --quiet
docker compose build
docker compose up -d
docker compose ps
docker compose logs --tail 120 api frontend
```

Browser/API verification will cover:

- credentialed requests from each approved origin;
- successful preflight responses;
- rejection of an unapproved origin;
- Vault cookie login, session lookup, and logout;
- application-token login and authenticated calls;
- readiness behavior during dependency failure;
- responsive layout, keyboard access, and visible loading/error states.
- Deployment verification will cover a timestamped PostgreSQL backup, previous
  image capture, API and frontend health checks, and application-image rollback
  on failed rollout. Database migrations remain forward-only during automatic
  rollback; the backup is retained for manual recovery.

### 8. Documentation updates — [x]

Update `README.md` and `APP_STRUCTURE_BLUEPRINT.md` to document:

- exact database-backed CORS behavior;
- database-backed origin management and migration seed behavior;
- the four approved origins;
- the authoritative `backend/.env` runtime source;
- corrected published ports;
- real readiness semantics;
- development versus production startup commands;
- the fact that OAuth scaffolding remains unmounted unless separately
  implemented.

## Delivery order

1. Add failing CORS and readiness tests.
2. Implement environment-backed CORS and dependency-aware health checks.
3. Harden backend lifecycle, logging, and Compose production behavior.
4. Harden frontend configuration and authentication handling.
5. Apply the Tailwind design-system refresh.
6. Run focused tests, full tests, Compose checks, and browser verification.
7. Verify existing connected-application contracts and add versioned endpoints
   before any incompatible API evolution; require v2 endpoints to remain
   backward-compatible or use explicit opt-in for documented differences.
8. Update documentation and provide a deployment/rollback summary.

No commit or push should be made until explicitly requested.

## Progress log

### 2026-11-30

- Implemented explicit credentialed CORS with database-backed active origins.
- Added the `auth.allowed_origins` table, migration seed, and startup
  loading/validation; CORS no longer depends on `backend/.env`.
- Added an executable API deployment entrypoint that runs `alembic upgrade
  head` before starting Uvicorn for both Compose and direct image deployments.
- Updated the GitHub deployment workflow to run on `main` as well as `master`,
  run the full backend suite plus frontend lint/build before image publishing,
  use the image entrypoint, and wait for dependency-aware API and frontend
  readiness after the rollout.
- Made readiness verify PostgreSQL and Redis.
- Added SQLAlchemy pool health settings, graceful engine disposal, safer Redis
  lifecycle handling, and removed sensitive login/profile print statements.
- Made Compose startup wait for API health, removed API reload mode, added API
  and frontend health checks, made the frontend port configurable, and changed
  the frontend image to a multi-stage static Nginx build.
- Added a pre-deploy PostgreSQL dump and automatic application-image rollback
  when post-deploy health checks fail. Backups are retained because database
  migrations are not automatically reversed.
- Added frontend URL validation, request cancellation, a top-level error
  boundary, and refreshed the navigation, auth, home, and global Tailwind
  styling.
- Verified the full backend suite, frontend lint, frontend production bundling,
  Compose configuration, database migration/startup, readiness, frontend
  health, and live CORS behavior for all four approved origins plus a rejected
  origin.
- Existing `/api/v1/auth/*` and `/api/v1/vault/auth/*` route contract tests
  remain passing; no v2 namespace was needed for this work because the changes
  were compatible and additive.

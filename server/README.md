# MadCraves Social API

Standalone Node.js service deployed separately from the Electron/Vite desktop application.

## Hostinger Web App settings

- Repository: `madcraves/ai-content-studio`
- Branch: `main` after merging the deployment PR
- Root directory: `server`
- Framework preset: `Other` (plain Node.js HTTP server)
- Runtime: Node.js 22.x
- Build command: none
- Entry file: `src/index.js` if the panel requires one
- Start command: `npm start`

Hostinger installs dependencies from `server/package.json`. The health-only service still starts when no database is configured.

## PostgreSQL setup (new in 0.3.0)

Provision PostgreSQL 15+ and a dedicated database role. Configure these server-side Hostinger environment variables:

- `DATABASE_URL`: private PostgreSQL connection string; never commit it or place it in the desktop app.
- `PGSSL=true` when the database provider requires TLS.
- `PGSSL_REJECT_UNAUTHORIZED=true` unless the provider explicitly documents another CA setup.

Run the schema migration once from the server environment:

```sh
npm run migrate
```

Migrations are ordered, transactional, protected by an advisory lock and checksummed. Never edit an applied migration; add a new numbered migration instead. Do not run migrations from web requests or automatically on every app startup.

The schema creates users, agencies, memberships, client workspaces, brands, social connection metadata, a ciphertext-only credential table, content posts, per-platform targets, sessions and audit events. Tenant-owned tables use PostgreSQL row-level security (RLS). Future handlers must set `app.current_agency_id` with `SET LOCAL` inside the same transaction after checking membership. Never trust a tenant ID from a request without membership validation.

The credential table accepts ciphertext and envelope-encryption metadata only. No token encryption/decryption, OAuth flow, authentication endpoints or publishing endpoints are implemented in this milestone. Never insert plaintext social tokens.

## Health checks

- `/`
- `/health`
- `/api/v1/health`

A successful response contains `ok: true`, service status, version, timestamp and a request ID. Responses include baseline security headers and are not cacheable.

## Local verification

From this directory run `npm test`, `npm run migrate` (with DATABASE_URL), then `npm start`.

## Security boundary

This milestone adds the relational schema and migration runner only. Cloud authentication, tenant-aware API routes, OAuth state/PKCE, key management, provider adapters, publishing workers and analytics remain unimplemented.

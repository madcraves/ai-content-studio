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

The credential table accepts ciphertext and envelope-encryption metadata only. Meta OAuth is being introduced in a separate milestone. Never insert plaintext social tokens.

## Meta OAuth configuration (new)

Configure these values in the Hostinger Node.js app environment; never commit them or put them in the Electron renderer:

- `META_APP_ID=30143342175257701` (the existing MadCraves Meta app)
- `META_APP_SECRET`: the App Secret from Meta Developer settings
- `META_REDIRECT_URI=https://social-api.madcraves.com/api/v1/oauth/meta/callback` (must also be an exact Valid OAuth Redirect URI in the Meta app)
- `OAUTH_ENCRYPTION_KEY`: a fresh, randomly generated 32-byte key encoded as 64 hexadecimal characters or base64. Keep a secure offline backup; changing it makes existing encrypted tokens unreadable.
- `META_GRAPH_VERSION`: optional Graph API version, default `v22.0`; set this to a currently supported version enabled for the Meta app.

The OAuth start endpoint requires a valid Supabase access token and a cloud workspace UUID belonging to the authenticated user's agency. OAuth state is random, hashed at rest, single-use and expires after ten minutes. Callback tokens are encrypted with AES-256-GCM before storage. Only Facebook Pages and linked Instagram Professional accounts are discovered. The callback never returns access tokens to the browser. The desktop Social Hub still needs its cloud-auth/workspace bridge and Connect UI before users can initiate this flow from the app; this server milestone alone does not enable the button or publishing.

## Health checks

- `/`
- `/health`
- `/api/v1/health`

A successful response contains `ok: true`, service status, version, timestamp and a request ID. Responses include baseline security headers and are not cacheable.

## Local verification

From this directory run `npm test`, `npm run migrate` (with DATABASE_URL), then `npm start`.

## Security boundary

This milestone adds the relational schema and migration runner only. Cloud authentication, tenant-aware API routes, OAuth state/PKCE, key management, provider adapters, publishing workers and analytics remain unimplemented.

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

The schema creates users, agencies, memberships, client workspaces, brands, social connection metadata, a ciphertext-only credential table, content posts, per-platform targets, sessions and audit events. Migration `0004_local_workspace_mapping.sql` adds a per-agency, per-device mapping from each local SQLite workspace ID to a cloud workspace UUID, avoiding collisions when multiple desktops use the same numeric SQLite ID. Tenant-owned tables use PostgreSQL row-level security (RLS). Cloud handlers verify the Supabase access token and agency membership, then scope workspace operations to the agency. Never trust a tenant ID from a request without membership validation.

The credential table accepts ciphertext and envelope-encryption metadata only. Meta Page tokens are encrypted with AES-256-GCM before storage; plaintext social tokens are never stored in PostgreSQL or desktop SQLite.

## Meta OAuth configuration (new)

Configure these values in the Hostinger Node.js app environment; never commit them or put them in the Electron renderer:

- `META_APP_ID=30143342175257701` (the existing MadCraves Meta app)
- `META_APP_SECRET`: the App Secret from Meta Developer settings
- `META_REDIRECT_URI=https://social-api.madcraves.com/api/v1/oauth/meta/callback` (must also be an exact Valid OAuth Redirect URI in the Meta app)
- `OAUTH_ENCRYPTION_KEY`: a fresh, randomly generated 32-byte key encoded as 64 hexadecimal characters or base64. Keep a secure offline backup; changing it makes existing encrypted tokens unreadable.
- `META_GRAPH_VERSION`: optional Graph API version, default `v22.0`; set this to a currently supported version enabled for the Meta app.

The OAuth start endpoint requires a valid Supabase access token and a cloud workspace UUID belonging to the authenticated user's agency. OAuth state is random, hashed at rest, single-use and expires after ten minutes. Callback tokens are encrypted with AES-256-GCM before storage. Only Facebook Pages and linked Instagram Professional accounts are discovered. The callback never returns access tokens to the browser. The desktop Social Hub now includes cloud sign-in, encrypted session persistence via Windows secure storage, local-to-cloud workspace mapping, and a Connect Facebook / Instagram action that opens the authorization URL in the system browser. Existing Supabase Auth users sign in with their account email/password. The desktop never receives the Meta App Secret or social access tokens. After approving in Facebook, use Refresh accounts in Social Hub to reload the saved profiles. Publishing, scheduling workers, Meta token refresh/revocation, and analytics are separate milestones.

## Desktop cloud sign-in and workspace API

- `POST /api/v1/auth/login` — exchange an existing Supabase Auth email/password for an access token and refresh token.
- `POST /api/v1/auth/refresh` — rotate a Supabase session using its refresh token.
- `GET /api/v1/cloud/workspaces` — list the signed-in user's agency workspaces.
- `POST /api/v1/cloud/workspaces/sync` — create/update the cloud mapping for a local client workspace.
- `GET /api/v1/cloud/workspaces/:workspaceId/accounts` — list connected social profiles in that workspace.
- `DELETE /api/v1/cloud/connections/:connectionId` — disconnect a profile and delete its stored credential.

The desktop persists Supabase session material only after Electron `safeStorage` encryption is available. The service-role key remains server-only. Workspace mappings are agency-scoped; local SQLite IDs are paired with the desktop's stable machine identifier and are never used as cloud UUIDs.

## Health checks

- `/`
- `/health`
- `/api/v1/health`

A successful response contains `ok: true`, service status, version, timestamp and a request ID. Responses include baseline security headers and are not cacheable.

## Local verification

From this directory run `npm test`, `npm run migrate` (with DATABASE_URL), then `npm start`.

## Security boundary

This milestone adds the relational schema and migration runner only. Cloud authentication, tenant-aware API routes, OAuth state/PKCE, key management, provider adapters, publishing workers and analytics remain unimplemented.

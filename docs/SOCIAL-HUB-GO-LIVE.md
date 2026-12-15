# Social Hub Meta go-live checklist

This checklist applies after the cloud-auth / Meta OAuth integration is merged to `main`.

## 1. Hostinger Node.js app

Keep the existing app root and runtime:

- Repository: `madcraves/ai-content-studio`
- Branch: `main`
- Root directory: `server`
- Runtime: Node.js 22
- Start command: `npm start`
- Build command: none

Keep the existing server-side values configured: `DATABASE_URL`, `PGSSL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SOCIAL_API_ADMIN_TOKEN`.

Add these server-only environment values:

- `META_APP_ID=30143342175257701`
- `META_APP_SECRET`: copy from the existing Meta Developer App's App Settings. Do not put this value in the desktop app or GitHub.
- `META_REDIRECT_URI=https://social-api.madcraves.com/api/v1/oauth/meta/callback`
- `OAUTH_ENCRYPTION_KEY`: generate a cryptographically random 32-byte key, encoded as 64 hexadecimal characters. Store a secure backup; losing or changing this key makes previously stored tokens unreadable.
- `META_GRAPH_VERSION`: optional; use a currently supported version enabled for the app.

Restart/redeploy the Hostinger Node.js app after saving environment values.

## 2. Apply database migrations

Open `https://social-api.madcraves.com/admin/supabase-check`, enter the existing Social API admin token, and verify PostgreSQL is connected. Click **Apply database updates** to apply any pending migrations. The runner is idempotent and records applied migration checksums.

Expected schema migrations: `0001_social_cloud_core.sql` through `0004_local_workspace_mapping.sql`.

## 3. Meta Developer App

In the existing Meta Developer App (App ID `30143342175257701`):

1. Add this exact URI to Valid OAuth Redirect URIs: `https://social-api.madcraves.com/api/v1/oauth/meta/callback`.
2. Ensure Facebook Login / OAuth redirect configuration is enabled.
3. Enable the required permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, and `instagram_content_publish`.
4. While the app remains in Development mode, use a Facebook account assigned an appropriate app role and which manages the test Page.
5. The Instagram account must be Professional and linked to that Facebook Page.

App Review / Advanced Access may be required before non-role users can authorize the app.

## 4. Desktop connection test

1. Install the latest AI Content Studio Windows build.
2. Open Social Hub → Accounts.
3. Sign in using an existing, confirmed Supabase Auth account.
4. Choose the correct local client workspace.
5. Click **Connect Facebook / Instagram** and approve the requested permissions in Facebook.
6. Return to Social Hub and click **Refresh accounts**.
7. Confirm the Facebook Page and linked Instagram Professional profile appear as connected.

The desktop stores the Supabase session using Electron secure storage. Meta access tokens remain encrypted on the server and are never returned to the renderer.

## 5. Not included in this milestone

This integration connects and lists Facebook Pages / Instagram Professional profiles and supports disconnecting stored connections. It does not yet publish posts, upload local media to cloud storage, run a server-side scheduler, refresh/revoke Meta tokens with the provider, or show platform analytics. Other social providers are also not yet connected.

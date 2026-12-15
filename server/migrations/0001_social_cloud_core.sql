CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_normalized text GENERATED ALWAYS AS (lower(trim(email))) STORED UNIQUE,
  password_hash text,
  display_name text NOT NULL DEFAULT '',
  email_verified_at timestamptz,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agency_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','manager','creator','publisher','client_approver','client_viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_id, user_id),
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_agency_memberships_user ON agency_memberships(user_id, agency_id);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_expiry ON auth_sessions(user_id, expires_at);

CREATE TABLE IF NOT EXISTS client_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_client_workspaces_agency_updated ON client_workspaces(agency_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_brands_workspace ON brands(agency_id, workspace_id);

CREATE TABLE IF NOT EXISTS social_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  brand_id uuid,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','tiktok','youtube','linkedin','x','pinterest')),
  external_account_id text NOT NULL,
  account_name text NOT NULL,
  account_type text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','connected','expired','revoked','error')),
  granted_scopes text[] NOT NULL DEFAULT '{}',
  token_expires_at timestamptz,
  connected_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id, agency_id) REFERENCES brands(id, agency_id) ON DELETE SET NULL (brand_id),
  UNIQUE (id, agency_id),
  UNIQUE (agency_id, platform, external_account_id)
);
CREATE INDEX IF NOT EXISTS idx_social_connections_workspace ON social_connections(agency_id, workspace_id, platform);

-- Store ciphertext and envelope-encryption metadata only; plaintext tokens are forbidden.
CREATE TABLE IF NOT EXISTS oauth_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL,
  access_token_ciphertext bytea NOT NULL,
  refresh_token_ciphertext bytea,
  encryption_key_version text NOT NULL,
  nonce bytea NOT NULL,
  auth_tag bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (connection_id, agency_id) REFERENCES social_connections(id, agency_id) ON DELETE CASCADE,
  UNIQUE (connection_id)
);

CREATE TABLE IF NOT EXISTS content_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  brand_id uuid,
  caption text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','scheduled','queued','publishing','published','failed','cancelled')),
  scheduled_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id, agency_id) REFERENCES brands(id, agency_id) ON DELETE SET NULL (brand_id),
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_content_posts_workspace_schedule ON content_posts(agency_id, workspace_id, scheduled_at);

CREATE TABLE IF NOT EXISTS post_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  post_id uuid NOT NULL,
  connection_id uuid,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','tiktok','youtube','linkedin','x','pinterest')),
  caption text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_approval','approved','scheduled','queued','publishing','published','failed_retryable','failed_permanent','needs_manual_action','cancelled')),
  remote_post_id text,
  error_message text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (post_id, agency_id) REFERENCES content_posts(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (connection_id, agency_id) REFERENCES social_connections(id, agency_id) ON DELETE SET NULL (connection_id),
  UNIQUE (post_id, platform, connection_id)
);
CREATE INDEX IF NOT EXISTS idx_post_targets_post ON post_targets(agency_id, post_id);

CREATE TABLE IF NOT EXISTS audit_events (
  id bigserial PRIMARY KEY,
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_events_agency_created ON audit_events(agency_id, created_at DESC);

-- Tenant-owned records are protected even if a query omits agency_id.
ALTER TABLE agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE agencies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agencies
  USING (id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid);

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'agency_memberships','client_workspaces','brands','social_connections',
    'oauth_credentials','content_posts','post_targets','audit_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (agency_id = NULLIF(current_setting(''app.current_agency_id'', true), '''')::uuid) WITH CHECK (agency_id = NULLIF(current_setting(''app.current_agency_id'', true), '''')::uuid)',
      table_name
    );
  END LOOP;
END $$;

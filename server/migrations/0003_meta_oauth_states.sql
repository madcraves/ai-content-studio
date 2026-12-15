-- One-time OAuth state is short-lived, single-use and contains no provider tokens.
-- This table is accessed only by the server's database role; it is not exposed by the client API.
CREATE TABLE IF NOT EXISTS meta_oauth_states (
  state_hash text PRIMARY KEY,
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_meta_oauth_states_expiry ON meta_oauth_states(expires_at);

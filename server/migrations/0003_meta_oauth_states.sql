-- Keep one-time OAuth state outside Supabase's exposed public API schema.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;

CREATE TABLE IF NOT EXISTS private.meta_oauth_states (
  state_hash text PRIMARY KEY,
  agency_id uuid NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES public.client_workspaces(id, agency_id) ON DELETE CASCADE
);
REVOKE ALL ON TABLE private.meta_oauth_states FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE private.meta_oauth_states TO service_role;
CREATE INDEX IF NOT EXISTS idx_meta_oauth_states_expiry ON private.meta_oauth_states(expires_at);

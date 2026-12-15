-- Device-bound authentication for the MadCraves desktop Social Hub.
-- Only a SHA-256 digest of the device bearer credential is stored server-side.
CREATE TABLE IF NOT EXISTS private.device_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  device_label text NOT NULL DEFAULT 'MadCraves AI Content Studio',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
REVOKE ALL ON TABLE private.device_credentials FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.device_credentials TO service_role;
CREATE INDEX IF NOT EXISTS idx_device_credentials_user_active
  ON private.device_credentials(user_id, created_at DESC)
  WHERE revoked_at IS NULL;

-- Bind one-time Meta OAuth state to the initiating desktop device as well as its tenant.
ALTER TABLE private.meta_oauth_states
  ADD COLUMN IF NOT EXISTS device_credential_id uuid
  REFERENCES private.device_credentials(id) ON DELETE CASCADE;

-- Link local Electron client workspaces to agency-scoped cloud workspaces.
ALTER TABLE client_workspaces
  ADD COLUMN IF NOT EXISTS local_device_id text,
  ADD COLUMN IF NOT EXISTS local_workspace_id bigint;

DROP INDEX IF EXISTS idx_client_workspaces_local_mapping;
CREATE UNIQUE INDEX IF NOT EXISTS idx_client_workspaces_local_mapping
  ON client_workspaces (agency_id, local_device_id, local_workspace_id)
  WHERE local_device_id IS NOT NULL AND local_workspace_id IS NOT NULL;

-- Shared content library and media metadata foundation.
-- Binary files live in Supabase Storage; PostgreSQL stores metadata and references only.

CREATE TABLE IF NOT EXISTS content_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid,
  parent_folder_id uuid,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (parent_folder_id, agency_id) REFERENCES content_folders(id, agency_id) ON DELETE CASCADE,
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_content_folders_scope ON content_folders(agency_id, workspace_id, parent_folder_id);

CREATE TABLE IF NOT EXISTS content_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid,
  brand_id uuid,
  folder_id uuid,
  content_type text NOT NULL CHECK (content_type IN ('blog','article','seo_article','website_page','social_post','email','ad_copy','landing_page','video_script','other')),
  title text NOT NULL DEFAULT '',
  slug text,
  body text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved','scheduled','published','archived')),
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  focus_keyword text NOT NULL DEFAULT '',
  keywords text[] NOT NULL DEFAULT '{}',
  canonical_url text,
  published_url text,
  scheduled_at timestamptz,
  published_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (brand_id, agency_id) REFERENCES brands(id, agency_id) ON DELETE SET NULL (brand_id),
  FOREIGN KEY (folder_id, agency_id) REFERENCES content_folders(id, agency_id) ON DELETE SET NULL (folder_id),
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_content_items_library ON content_items(agency_id, workspace_id, content_type, status, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_content_items_folder ON content_items(agency_id, folder_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_content_items_workspace_slug ON content_items(agency_id, workspace_id, slug) WHERE slug IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS content_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  content_item_id uuid NOT NULL,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  snapshot jsonb NOT NULL,
  change_note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (content_item_id, agency_id) REFERENCES content_items(id, agency_id) ON DELETE CASCADE,
  UNIQUE (content_item_id, revision_number),
  UNIQUE (id, agency_id)
);
CREATE INDEX IF NOT EXISTS idx_content_revisions_item ON content_revisions(agency_id, content_item_id, revision_number DESC);

CREATE TABLE IF NOT EXISTS media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  workspace_id uuid,
  folder_id uuid,
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  storage_provider text NOT NULL DEFAULT 'supabase',
  storage_bucket text NOT NULL DEFAULT 'madcraves-media',
  object_path text NOT NULL,
  original_filename text NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  width integer,
  height integer,
  duration_seconds numeric(12,3),
  alt_text text NOT NULL DEFAULT '',
  caption text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (workspace_id, agency_id) REFERENCES client_workspaces(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (folder_id, agency_id) REFERENCES content_folders(id, agency_id) ON DELETE SET NULL (folder_id),
  UNIQUE (id, agency_id),
  UNIQUE (storage_bucket, object_path)
);
CREATE INDEX IF NOT EXISTS idx_media_assets_library ON media_assets(agency_id, workspace_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_folder ON media_assets(agency_id, folder_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS content_item_media (
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  content_item_id uuid NOT NULL,
  media_asset_id uuid NOT NULL,
  usage_role text NOT NULL DEFAULT 'attachment' CHECK (usage_role IN ('cover','inline','attachment','social_media')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (content_item_id, media_asset_id, usage_role),
  FOREIGN KEY (content_item_id, agency_id) REFERENCES content_items(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (media_asset_id, agency_id) REFERENCES media_assets(id, agency_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_content_item_media_asset ON content_item_media(agency_id, media_asset_id);

CREATE TABLE IF NOT EXISTS content_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_id, name),
  UNIQUE (id, agency_id)
);

CREATE TABLE IF NOT EXISTS content_item_tags (
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  content_item_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  PRIMARY KEY (content_item_id, tag_id),
  FOREIGN KEY (content_item_id, agency_id) REFERENCES content_items(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id, agency_id) REFERENCES content_tags(id, agency_id) ON DELETE CASCADE
);

-- Enforce tenant isolation for every new agency-owned table.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'content_folders','content_items','content_revisions','media_assets',
    'content_item_media','content_tags','content_item_tags'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (agency_id = NULLIF(current_setting(''app.current_agency_id'', true), '''')::uuid) WITH CHECK (agency_id = NULLIF(current_setting(''app.current_agency_id'', true), '''')::uuid)',
      table_name
    );
  END LOOP;
END $$;

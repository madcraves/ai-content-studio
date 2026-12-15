# Shared Content Library & Media Storage

## What this migration adds

Migration `0002_content_library_media.sql` adds a tenant-scoped foundation for reusable content and media metadata:

- `content_items`: blog posts, SEO articles, website pages, social posts, email copy, ad copy, landing pages, video scripts and other content.
- `content_revisions`: immutable JSON snapshots for version history.
- `content_folders` and `content_tags`: organization across a client workspace or agency.
- `media_assets`: file metadata and a private Supabase Storage object reference. Binary data is deliberately not stored in PostgreSQL.
- `content_item_media` and `content_item_tags`: reusable many-to-many relationships.

All new agency-owned tables have forced row-level security and the same `app.current_agency_id` tenant policy as the existing Social API schema. Migration 0001 is not modified.

## Media upload design

The intended storage bucket is private `madcraves-media`. The database stores the bucket and object path, never the service-role key or raw file bytes. Upload/download access must be mediated by authenticated, workspace-scoped API routes that issue short-lived signed URLs. The service-role key remains server-only.

## Rollout sequence

1. Apply this additive database migration and verify all seven new tables have tenant RLS.
2. Complete the user-session / agency-membership authorization path for desktop clients.
3. Provision the private Supabase Storage bucket and add signed upload, list, preview/download and delete endpoints with MIME/size validation.
4. Add the Media Library interface and connect the Social Hub composer to select/upload reusable assets.
5. Add content-library list/editor/revision UI and connect existing blog/SEO generation workflows.

The schema foundation alone does not mean the upload UI or cloud upload endpoints are live. Those are subsequent implementation steps and must be tested before being described as available.

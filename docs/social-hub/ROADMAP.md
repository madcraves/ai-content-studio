# MadCraves Social Hub — Development Roadmap

This roadmap separates planned work from verified implementation. Nothing below should be described as implemented until code exists and tests pass.

## Milestone 0 — Product and API feasibility (current)

- [x] Confirm Social Hub as a native module inside AI Content Studio.
- [x] Confirm agency/client-workspace use case.
- [x] Define multi-tenant architecture and per-target publishing model.
- [ ] Register/verify developer applications and business eligibility for all seven networks.
- [ ] Create platform capability matrix with supported post types, permissions, review requirements, limits and fallback modes.
- [ ] Confirm domain, hosting, data residency and operating budget.

**Exit:** API feasibility, OAuth scopes, app review dependencies and manual fallbacks are recorded per platform.

## Milestone 1 — Foundation

- [x] Add Social Hub navigation and native React module inside the existing Electron desktop app.
- [x] Keep Social Hub in the existing AI Content Studio repository; use a hosted API only for secure multi-user and publishing services.
- [ ] Add API and background-worker workspaces.
- [ ] Set up CI, linting, unit tests and automated database migration tests.
- [ ] Run the existing desktop TypeScript build/type-check after Social Hub integration.
- [x] Implement local persistent client workspaces in the existing SQLite database.
- [x] Implement local persistent Social Hub post drafts with client ownership and supported-channel validation.
- [x] Store each selected platform as an independent draft target with its own caption, lifecycle status, remote post ID and error fields.
- [x] Add optional per-platform caption overrides in the composer; blank overrides inherit the main caption.
- [x] Backfill existing saved drafts into per-platform target records without deleting legacy draft data.
- [ ] Implement cloud authentication, agency memberships, role-based access and multi-device sync.
- [ ] Add audit log and tenant-isolation integration tests.
- [ ] Add media upload service and private object storage.
- [ ] Publish OpenAPI specification and API versioning rules.

**Exit:** An agency can create isolated client workspaces, invite team members and upload brand assets.

## Milestone 2 — Social account connections

- [x] Add client-scoped social profile metadata cache in SQLite; credential fields are deliberately excluded.
- [x] Expose read-only account profile metadata to the renderer through licensed IPC.
- [x] Add per-client account overview with connection state, profile type and granted-scope display.
- [ ] Implement hosted OAuth connection framework with state, PKCE, encrypted server-side token storage and refresh.
- [ ] Add account discovery and connection health.
- [ ] Integrate Meta Pages and eligible Instagram professional accounts.
- [ ] Add LinkedIn organization/member account support where approved.
- [ ] Add Pinterest, YouTube, TikTok and X adapters after their app approvals and scope checks.
- [ ] Add reconnect, revoke, token-expiry alerts and audit events.

**Exit:** A workspace can connect eligible accounts and see accurate permissions/capabilities for each profile.

## Milestone 3 — Composer and publishing engine

- [x] Unified composer with per-platform caption overrides.
- [ ] Media upload and per-platform media overrides.
- [ ] Platform previews and preflight validation.
- [x] Persistent drafts with edit/delete and per-platform caption overrides.
- [ ] Approval workflow and client comments.
- [x] Local scheduled-post dates and client-scoped calendar queue (reminder only; no auto-publishing).
- [ ] Hosted queue, idempotency, retries and dead-letter queue.
- [ ] Per-target status and partial-success reporting.
- [ ] Manual publishing/handoff path for unsupported API actions.

**Exit:** One content item can be scheduled to multiple authorized profiles with independent outcomes.

## Milestone 4 — Calendar, bulk tools and team workflow

- [ ] Day/week/month calendar and drag-to-reschedule.
- [ ] Bulk CSV/import and reusable post templates.
- [ ] Media library, folders, tags and duplicate detection.
- [ ] Approval rules per client and per post.
- [ ] Notifications and activity history.

## Milestone 5 — Analytics and AI

- [ ] Platform analytics adapters and normalized metric definitions.
- [ ] Per-client and cross-client reporting with permission checks.
- [ ] AI caption, hashtag and repurposing assistance.
- [ ] Brand voice and content brief per workspace.
- [ ] AI suggestions remain drafts until a human approves them.

## Milestone 6 — Desktop integration and production hardening

- [ ] Connect the in-app Social Hub module to the hosted API using short-lived authenticated sessions.
- [ ] Send generated content to a chosen client workspace as a draft.
- [ ] Open Social Hub calendar/posts from the desktop app.
- [ ] Production monitoring, backups, restore drills, rate-limit dashboards and incident runbooks.
- [ ] Security review, privacy policy, terms, data deletion/export and provider app reviews.
- [ ] Pilot with MadCraves-managed clients before wider rollout.

## Release gates

- **Internal alpha:** agency/workspace/brand, users, media, drafts; no live publishing.
- **Private beta:** first approved platform adapters and real-account publishing tests.
- **Client beta:** approvals, audit log, per-target status, client access and support process.
- **Public release:** required app reviews completed, security/tenant tests pass, operational monitoring and support documented.

## Current verified status

- Existing desktop repository: `madcraves/ai-content-studio`, Electron + React + TypeScript + SQLite.
- Social Hub architecture, roadmap and desktop integration contract are committed on branch `feature/social-hub-foundation`.
- A native Social Hub module appears in the existing desktop sidebar. Client workspaces and post drafts are now stored in the existing SQLite database through licensed Electron IPC. Three initial workspaces are seeded only when the Social Hub client table is empty.
- The composer stores local drafts and selected platform names. Each destination has its own persisted target record and status; users can optionally override the caption per platform, while blank overrides inherit the main caption. Legacy drafts are backfilled on app startup. This is a data-model foundation only and does not publish anything to social networks.
- Client workspaces and drafts persist locally. Drafts can be edited/deleted, per-platform captions are saved, and scheduled dates appear in a client-scoped local calendar. The local schedule is not an auto-publishing queue. A client-scoped, token-free social profile metadata cache and read-only IPC/UI path are implemented; no profiles are populated yet. There is no cloud account system, cross-device sync, live social OAuth connection or publishing.
- The initial Social Hub TypeScript fix passed the Windows installer workflow and produced v1.0.210. The next milestone adds editable drafts and a local schedule; live publishing remains blocked on hosted OAuth infrastructure and approved provider developer apps.

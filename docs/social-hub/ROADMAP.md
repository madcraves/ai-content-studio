# MadCraves Social Hub — Development Roadmap

This roadmap separates planned work from verified implementation. Nothing below should be described as implemented until code exists and tests pass.

## Milestone 0 — Product and API feasibility (current)

- [x] Confirm standalone web platform plus AI Content Studio integration.
- [x] Confirm agency/client-workspace use case.
- [x] Define multi-tenant architecture and per-target publishing model.
- [ ] Register/verify developer applications and business eligibility for all seven networks.
- [ ] Create platform capability matrix with supported post types, permissions, review requirements, limits and fallback modes.
- [ ] Confirm domain, hosting, data residency and operating budget.

**Exit:** API feasibility, OAuth scopes, app review dependencies and manual fallbacks are recorded per platform.

## Milestone 1 — Foundation

- [ ] Create standalone Social Hub repository and web/API/worker workspace.
- [ ] Set up CI, linting, type-checking, unit tests, migrations and Docker development environment.
- [ ] Implement authentication, agency, client workspace, brand, memberships and role-based access.
- [ ] Add audit log and tenant-isolation integration tests.
- [ ] Add media upload service and private object storage.
- [ ] Publish OpenAPI specification and API versioning rules.

**Exit:** An agency can create isolated client workspaces, invite team members and upload brand assets.

## Milestone 2 — Social account connections

- [ ] Implement OAuth connection framework with state, PKCE, encrypted token storage and refresh.
- [ ] Add account discovery and connection health.
- [ ] Integrate Meta Pages and eligible Instagram professional accounts.
- [ ] Add LinkedIn organization/member account support where approved.
- [ ] Add Pinterest, YouTube, TikTok and X adapters after their app approvals and scope checks.
- [ ] Add reconnect, revoke, token-expiry alerts and audit events.

**Exit:** A workspace can connect eligible accounts and see accurate permissions/capabilities for each profile.

## Milestone 3 — Composer and publishing engine

- [ ] Unified composer with per-platform caption and media overrides.
- [ ] Platform previews and preflight validation.
- [ ] Drafts, approval workflow and client comments.
- [ ] Queue, calendar scheduling, idempotency, retries and dead-letter queue.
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

- [ ] Add Social Hub sign-in/connect experience to AI Content Studio.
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
- Social Hub architecture and roadmap are being added on branch `feature/social-hub-foundation`.
- No Social Hub runtime code, OAuth connection or publishing adapter has been implemented or tested yet.

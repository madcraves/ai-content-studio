# MadCraves Social Hub — Architecture

**Status:** Proposed architecture / foundation milestone  
**Product decision:** Native module inside the existing MadCraves AI Content Studio desktop application  
**Primary use case:** MadCraves agency manages multiple client workspaces and social profiles  
**Platforms:** Facebook, Instagram, TikTok, YouTube, LinkedIn, X, Pinterest

## Product boundaries

Social Hub is a multi-tenant agency product. Social Hub is a first-class module inside the existing Electron + React + TypeScript AI Content Studio. It shares the app shell and user experience with AI writing, SEO and WordPress workflows. The desktop client is the agency workspace UI; a secure hosted API and background workers will handle multi-user sync, OAuth token custody, scheduling and publishing. Never store long-lived social OAuth tokens in the desktop app.

## Recommended deployable architecture

- **Desktop client:** Existing Electron + React + TypeScript app; Social Hub is a native in-app module.
- **Cloud API:** Node.js + TypeScript (Fastify or NestJS), versioned REST API and webhook endpoints.
- **Database:** PostgreSQL; tenant-scoped relational data and migrations.
- **Queue:** Redis + BullMQ for scheduled posts, retries, media processing and analytics sync.
- **Object storage:** S3-compatible storage for media, thumbnails and exports; signed upload/download URLs.
- **Workers:** Separate publishing and analytics workers so long uploads do not block API requests.
- **Observability:** Structured logs, job traces, provider error codes, metrics and audit events.
- **Deployment:** Docker-based services; managed Postgres/Redis/object storage initially, with a VPS-compatible deployment path.

Keep provider adapters behind interfaces. Do not couple UI screens or business logic directly to any social network SDK.

## Tenant and workspace model

Agency is the tenant boundary. Each agency can contain multiple client workspaces. A workspace can contain one or more brands; each brand owns its connected social accounts, media folders, content and reporting.

Core entities:
- Agency, User, Membership, Role
- The desktop SQLite connection cache stores only social profile metadata (platform, external profile ID/name/type, granted scopes, status and expiry metadata). It must never contain access tokens, refresh tokens, client secrets or authorization codes.
- ClientWorkspace, Brand
- SocialConnection, SocialProfile, OAuthCredential
- MediaAsset, ContentPost, PostTarget, PublishingJob, PublishAttempt
- ApprovalRequest, Comment, ContentLabel, CalendarSlot
- AnalyticsSnapshot, AuditEvent, WebhookEvent

Every tenant-owned record carries `agency_id`; workspace-owned records also carry `workspace_id`. Enforce access with server-side authorization and PostgreSQL row-level security (or equivalent tenant-scoped query policies). Never trust tenant IDs supplied by the browser without validating membership. A client user must not access another client's workspace.

Suggested roles: Agency Owner, Agency Admin, Manager, Creator, Publisher, Client Approver, Client Viewer. Permissions should be capability-based, not hard-coded to screen names.

## Publishing domain

A post is a parent content record with one or more independent targets. The local desktop foundation now persists one target per selected platform, including an independently editable caption, lifecycle status, remote post ID, error message and published timestamp. The composer supports optional caption overrides per platform; blank overrides inherit the main caption. Each target will later store its selected social profile, media mapping, platform options and schedule. This supports one compose action with platform-specific overrides and partial success.

State model:
- draft → awaiting_approval → approved → scheduled → queued → publishing → published
- Failure paths: failed_retryable, failed_permanent, needs_manual_action, cancelled
- Preserve each attempt and provider response metadata (redacted); never overwrite prior attempt history.

A publish request creates one idempotent job per target. Use an outbox/transactional enqueue pattern, idempotency keys, bounded retries with exponential backoff, provider-aware rate limits and dead-letter handling. One platform failing must not cancel successful targets. Show per-network outcomes and allow retry only for failed targets.

Do not promise identical output across networks. The composer needs platform-specific previews, media validation, caption limits, aspect-ratio checks, privacy/visibility choices and platform-required metadata. Provide a manual handoff state where official APIs do not permit the requested format or action.

## Social integrations

Build one adapter per platform implementing a common contract:
- connect / OAuth callback / refresh / revoke
- discover and verify authorized profiles
- validate media and target-specific payload
- publish / poll asynchronous status
- fetch supported post and account analytics
- normalize errors, rate limits and capability metadata

Initial adapter order: Meta (Facebook Pages + eligible Instagram professional accounts), LinkedIn, Pinterest, YouTube, TikTok, X. The exact order can change after developer-app approvals and account eligibility are verified.

Store only encrypted refresh/access tokens server-side. Encrypt with a managed KMS or envelope encryption; keep encryption keys outside the database. Record granted scopes, expiry, token health and reconnection state. Never log access tokens, client secrets or signed media URLs.

## AI Content Studio integration

Social Hub lives inside AI Content Studio. The current local-first milestone uses the existing SQLite database through the Electron main process and typed preload IPC. A hosted API will be added for multi-user cloud sync and social publishing. The desktop app may:
- send generated copy/media to a selected client workspace as a draft;
- retrieve workspace/brand context and approved assets;
- open a specific Social Hub post/calendar item in the browser;
- read publishing status for jobs created by that user.

The desktop app must not publish directly to social networks or store social OAuth refresh tokens. Social Hub remains the publishing authority and enforces client permissions and approval rules.

## Security and privacy baseline

- HTTPS everywhere; secure, HttpOnly, SameSite cookies for browser sessions.
- OAuth state + PKCE; strict redirect URI allowlists; token rotation and revocation.
- RBAC + tenant isolation on every API request and background job.
- Malware/type/size checks for uploads; signed URLs; private buckets by default.
- Audit log for connections, content edits, approvals, publish actions and role changes.
- Secrets redaction, rate limiting, CSRF protection, CSP and dependency scanning.
- Data export and deletion workflows per workspace; retention controls for logs and analytics.
- Never let a worker process a job without re-checking target ownership, approval state and connection health.

## Non-goals for the first release

No scraping, browser automation to bypass APIs, password collection, unofficial endpoints, automatic engagement bots or guaranteed support for every post format. Comments/inbox management, social listening, ad management and white-label billing are later modules.

## Desktop module UX

- Add Social Hub to the existing left navigation without replacing current pages.
- Keep AI Article Generator, Article Library, SEO, WordPress Websites and existing provider workflows intact.
- Reuse generated copy and media as Social Hub drafts.
- Keep provider OAuth tokens server-side; desktop stores only short-lived session credentials.

## Acceptance criteria for the architecture milestone

1. Tenant/workspace/brand boundaries and roles are documented.
2. Every post can fan out to independent per-platform targets.
3. Publishing supports partial success, retries, idempotency and audit history.
4. Social credentials are server-side encrypted and never exposed to the desktop client.
5. Desktop integration uses the hosted Social Hub API when cloud sync and publishing services are introduced.
6. API restrictions and unsupported actions are represented as explicit capabilities, not hidden assumptions.

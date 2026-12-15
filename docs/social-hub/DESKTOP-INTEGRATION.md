# Social Hub — Native AI Content Studio Module

## Product decision

Social Hub is a first-class section inside the existing Electron + React + TypeScript MadCraves AI Content Studio. It is not a separate Next.js application. The existing article generation, SEO, WordPress and AI provider features remain unchanged.

## In-app navigation

- Add **Social Hub** to the existing sidebar.
- Client workspace selector: Pioneer Billing, Alfajar Travel, MadCraves and future clients.
- Social account manager for Facebook, Instagram, TikTok, YouTube, LinkedIn, X and Pinterest.
- Unified composer with per-platform previews and overrides.
- Drafts, approval workflow, calendar, publishing status and analytics.

## Architecture boundary

The desktop app owns the UI and can provide generated text/media to Social Hub. A secure hosted API and background workers own:
- Agency/client membership, roles and tenant authorization.
- Social OAuth callbacks, encrypted access/refresh tokens and token refresh.
- Media storage, approval state, scheduled publishing jobs and retries.
- Provider webhooks, normalized analytics and audit history.

The desktop app must not store platform app secrets, social account passwords or long-lived OAuth tokens. Use short-lived authenticated sessions and server-side authorization.

## Current desktop API integration contract (planned; not implemented)

- `GET /api/v1/me` — current user and agency memberships.
- `GET /api/v1/workspaces` — workspaces available to the current user.
- `GET /api/v1/workspaces/{workspaceId}/brands` — brands visible to the user.
- `GET /api/v1/workspaces/{workspaceId}/social-profiles` — authorized social profiles and capabilities.
- `POST /api/v1/workspaces/{workspaceId}/posts` — create a draft with optional target-specific content.
- `GET /api/v1/posts/{postId}` — retrieve content and per-target status.
- `POST /api/v1/posts/{postId}/submit-for-approval` — request approval where the role permits.
- `GET /api/v1/jobs/{jobId}` — retrieve publishing job status.

All endpoints require authenticated identity and server-side workspace authorization. Agency membership must be derived from the authenticated identity, not trusted from browser or desktop input.

## Current implementation status

The Social Hub navigation and native React module are integrated into the existing desktop renderer. Client workspaces and post drafts persist in the existing SQLite database via license-checked Electron IPC. The database seeds Pioneer Billing, Alfajar Travel and MadCraves only when the Social Hub client table is empty. Cloud sync, account connections, approvals, calendar scheduling, analytics and publishing are not yet implemented.

The initial module must not change the existing WordPress draft workflow.
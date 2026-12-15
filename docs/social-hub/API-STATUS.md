# MadCraves Social Hub — API milestone status

## Hosted API foundation
- [x] Standalone Node.js API under `server/`.
- [x] Health endpoints at `/`, `/health` and `/api/v1/health`.
- [x] Request IDs, baseline security headers and explicit HTTP method handling.
- [x] JSON 404 responses and Node.js HTTP regression tests.

## Cloud data foundation (0.3.0)
- [x] PostgreSQL schema for users, agencies, memberships, client workspaces and brands.
- [x] Social connection metadata and ciphertext-only credential storage schema.
- [x] Content posts, per-platform targets, sessions and audit event schema.
- [x] Tenant row-level security policies on agency-owned records.
- [x] Ordered, checksummed, transactional migrations with advisory locking.
- [ ] PostgreSQL provisioned and migrations applied in Hostinger.
- [ ] Runtime DB connection and tenant-scoped API handlers.
- [ ] Cloud authentication, session lifecycle and role authorization.
- [ ] OAuth state/PKCE and encrypted server-side token custody.
- [ ] Provider adapters and publishing workers.

This milestone does not add authentication, OAuth, database-backed API routes or live publishing. These remain blocked until the database is provisioned and tenant authorization and secret management are implemented and tested.

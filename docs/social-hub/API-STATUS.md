# MadCraves Social Hub — API milestone status

## Hosted API foundation

- [x] Standalone Node.js API bootstrapped under `server/` for Hostinger deployment.
- [x] Health endpoints exposed at `/`, `/health` and `/api/v1/health`.
- [x] Request IDs and baseline HTTP security headers.
- [x] Explicit HTTP method handling and JSON 404 responses.
- [x] Node.js built-in automated HTTP tests.
- [ ] Cloud authentication, agency memberships and tenant-scoped authorization.
- [ ] PostgreSQL persistence and migrations.
- [ ] OAuth state/PKCE and encrypted server-side token custody.
- [ ] Provider adapters and publishing workers.

This milestone does not add OAuth, database persistence or live publishing. Those remain blocked until authentication, tenant isolation, secret management and a supported database/worker deployment are designed and tested.

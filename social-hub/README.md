# MadCraves Social Hub

Standalone agency-facing social media management web application. This app lives in its own directory so it can be developed and deployed independently from the existing Electron AI Content Studio.

## Run locally

Requirements: Node.js 20.9+.

```bash
cd social-hub
npm install
npm run dev
```

Open http://localhost:3000.

## Current foundation preview

- Responsive agency dashboard.
- Sample client workspaces for Pioneer Billing, Alfajar Travel and MadCraves.
- Client selector and local add-client interaction.
- Social platform catalogue: Facebook, Instagram, TikTok, YouTube, LinkedIn, X and Pinterest.
- Draft composer preview (local UI only).
- Responsive navigation and dashboard cards.

## Important implementation status

The current screen uses in-memory sample data. It does **not** yet have authentication, persistent client records, a database, real connected social accounts, OAuth, scheduling or live publishing. No account is connected by this preview. Do not enter platform credentials into this app.

## Planned next steps

1. Add PostgreSQL schema and migrations for agencies, users, memberships, workspaces and brands.
2. Add authentication and tenant-scoped authorization.
3. Persist client and brand management.
4. Add media storage and signed uploads.
5. Add social OAuth connection framework and platform capability registry.
6. Implement per-platform publishing jobs and scheduling.
7. Integrate AI Content Studio through the authenticated Social Hub API.

See `../docs/social-hub/ARCHITECTURE.md` and `../docs/social-hub/ROADMAP.md` for architecture and milestone gates.

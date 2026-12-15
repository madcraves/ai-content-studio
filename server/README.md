# MadCraves Social API

Standalone Node.js service deployed separately from the Electron/Vite desktop application.

## Hostinger Web App settings

- Repository: `madcraves/ai-content-studio`
- Branch: `main` after merging the deployment PR
- Root directory: `server`
- Framework preset: `Other` (plain Node.js HTTP server)
- Runtime: Node.js 22.x
- Build command: none
- Entry file: `src/index.js` if the panel requires one
- Start command: `npm start`

Hostinger may run `npm install` automatically. The API currently has no external dependencies and no build step.

## Health checks

- `/`
- `/health`
- `/api/v1/health`

A successful response contains `ok: true`, service status, version, timestamp and a request ID. Responses include baseline security headers and are not cacheable.

## Local verification

From this directory run:

```sh
npm test
npm start
```

## Current scope and security boundary

The API currently exposes health checks only. It does not yet implement user authentication, tenant/workspace APIs, OAuth, database persistence, Meta account discovery, token encryption, publishing, queues or analytics.

Do not add Meta App Secret or social access tokens to this service yet. Before OAuth is introduced, implement authenticated secret configuration, encrypted credential storage, tenant authorization, audit logging and deployment-specific security review.

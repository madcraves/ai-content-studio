# MadCraves Social API

This is a standalone Node.js service deployed separately from the Electron/Vite desktop application.

## Hostinger Web App settings

- Repository: `madcraves/ai-content-studio`
- Branch: `feat/social-api-hostinger-bootstrap` (after PR merge, use `main`)
- Root directory: `server`
- Framework: Node.js (not Vite)
- Node.js: 22.x
- Build command: leave empty (no build step required)
- Start command: `npm start`

Hostinger may run `npm install` automatically. This service currently has no external dependencies.

## Health checks

- `/`
- `/health`
- `/api/v1/health`

A successful response is JSON with `ok: true`.

## Current scope

This bootstrap only proves that the hosted Node.js process starts and receives HTTP traffic. OAuth, database persistence, Meta account discovery, token encryption, publishing, queues, and analytics are **not implemented** yet. Do not enter Meta App Secret until a secure server-side secrets configuration and encrypted token storage are implemented.

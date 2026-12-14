# AI Content Studio ↔ Social Hub Integration

## Responsibility split

AI Content Studio remains the desktop AI writing and WordPress draft tool. Social Hub owns agency/client workspaces, social connections, approvals, scheduling, publishing and social analytics.

The desktop app must not contain platform app secrets, social account passwords or long-lived social OAuth tokens.

## Proposed user flow

1. User selects **Social Hub** from AI Content Studio.
2. Desktop opens the Social Hub web app using the system browser and an OAuth authorization-code + PKCE flow.
3. User chooses an agency, client workspace and brand they are authorized to access.
4. AI Content Studio can submit generated content and selected media as a Social Hub draft.
5. Social Hub validates target capabilities, stores the draft and returns a post ID and browser URL.
6. User reviews, requests approval or schedules/publishes inside Social Hub.
7. Desktop can retrieve the draft/publishing status through the authenticated API.

## Initial API surface (proposal; not implemented)

- `GET /api/v1/me` — current user and agency memberships.
- `GET /api/v1/workspaces` — workspaces available to the current user.
- `GET /api/v1/workspaces/{workspaceId}/brands` — brands visible to the user.
- `GET /api/v1/workspaces/{workspaceId}/social-profiles` — authorized social profiles and capabilities.
- `POST /api/v1/workspaces/{workspaceId}/posts` — create a draft with optional target-specific content.
- `GET /api/v1/posts/{postId}` — retrieve content and per-target status.
- `POST /api/v1/posts/{postId}/submit-for-approval` — request approval where the role permits.
- `GET /api/v1/jobs/{jobId}` — retrieve publishing job status.

All endpoints require authenticated identity and server-side workspace authorization. The API must derive agency membership from the authenticated session/token rather than trusting a client-provided agency ID.

## Draft payload shape (illustrative)

```json
{
  "workspaceId": "workspace-id",
  "brandId": "brand-id",
  "source": "ai-content-studio",
  "content": {
    "text": "Draft caption",
    "mediaAssetIds": []
  },
  "targets": [
    {
      "socialProfileId": "profile-id",
      "textOverride": null,
      "mediaAssetIds": [],
      "scheduledAt": null
    }
  ],
  "status": "draft"
}
```

The API must validate that each selected profile belongs to the specified brand/workspace and that the caller can create drafts there. The payload is a contract sketch, not a frozen schema; finalize it in OpenAPI with Zod validation and versioning.

## Desktop UX additions

- Add a Social Hub section with connection state and a **Open Social Hub** action.
- Add **Send to Social Hub as Draft** to the generated-content workflow.
- Show workspace/brand selection only after authenticated access is available.
- Display returned draft URL and status; never show provider access tokens.
- Preserve current WordPress draft publishing workflow independently.

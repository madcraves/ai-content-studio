import test from "node:test";
import assert from "node:assert/strict";
import { createSocialApiServer } from "../src/app.js";

async function withServer(run) {
  const server = createSocialApiServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test("Meta OAuth start refuses to run until server secrets are configured", async () => {
  const names = ["META_APP_SECRET", "META_REDIRECT_URI", "OAUTH_ENCRYPTION_KEY"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(baseUrl + "/api/v1/oauth/meta/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspace_id: "00000000-0000-4000-8000-000000000001" }),
      });
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.error, "meta_app_secret_not_configured");
      assert.equal(response.headers.get("cache-control"), "no-store");
    });
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("Meta OAuth callback does not expose configuration details", async () => {
  const names = ["META_APP_SECRET", "META_REDIRECT_URI", "OAUTH_ENCRYPTION_KEY"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(baseUrl + "/api/v1/oauth/meta/callback");
      const body = await response.text();
      assert.equal(response.status, 503);
      assert.match(body, /Meta connection not configured/);
      assert.doesNotMatch(body, /META_APP_SECRET|OAUTH_ENCRYPTION_KEY/);
    });
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

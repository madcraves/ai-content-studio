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

test("cloud workspace endpoints reject unauthenticated requests before database access", async () => {
  await withServer(async (baseUrl) => {
    const paths = [
      ["/api/v1/cloud/workspaces", "GET"],
      ["/api/v1/cloud/workspaces/sync", "POST"],
      ["/api/v1/cloud/workspaces/00000000-0000-4000-8000-000000000000/accounts", "GET"],
      ["/api/v1/cloud/connections/00000000-0000-4000-8000-000000000000", "DELETE"],
    ];
    for (const [path, method] of paths) {
      const response = await fetch(baseUrl + path, {
        method,
        ...(method === "POST" ? { headers: { "content-type": "application/json" }, body: "{}" } : {}),
      });
      assert.equal(response.status, 401, path);
      assert.equal((await response.json()).error, "authentication_required", path);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  });
});

test("cloud auth endpoints do not allow GET", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + "/api/v1/auth/login");
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "POST");
  });
});

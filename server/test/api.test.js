import test from "node:test";
import assert from "node:assert/strict";
import { createSocialApiServer } from "../src/app.js";

async function withServer(run) {
  const server = createSocialApiServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("health endpoints return online JSON and security headers", async () => {
  await withServer(async (baseUrl) => {
    for (const path of ["/", "/health", "/api/v1/health"]) {
      const response = await fetch(baseUrl + path);
      const payload = await response.json();
      assert.equal(response.status, 200);
      assert.equal(payload.ok, true);
      assert.equal(payload.status, "online");
      assert.equal(payload.version, "0.3.0");
      assert.ok(response.headers.get("x-request-id"));
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  });
});

test("HEAD health request returns headers without a body", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + "/health", { method: "HEAD" });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "");
  });
});

test("unknown routes return a stable JSON 404", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + "/api/v1/unknown");
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error, "not_found");
  });
});

test("unsupported methods return 405 and Allow header", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + "/health", { method: "POST" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
    assert.equal((await response.json()).error, "method_not_allowed");
  });
});

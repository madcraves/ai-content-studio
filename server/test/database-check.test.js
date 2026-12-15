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

test("PostgreSQL readiness check requires the admin token", async () => {
  const previous = process.env.SOCIAL_API_ADMIN_TOKEN;
  delete process.env.SOCIAL_API_ADMIN_TOKEN;
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/admin/database-check/verify`);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error, "unauthorized");
    });
  } finally {
    if (previous === undefined) delete process.env.SOCIAL_API_ADMIN_TOKEN;
    else process.env.SOCIAL_API_ADMIN_TOKEN = previous;
  }
});

test("PostgreSQL readiness check reports missing DATABASE_URL safely", async () => {
  const previous = { admin: process.env.SOCIAL_API_ADMIN_TOKEN, database: process.env.DATABASE_URL };
  process.env.SOCIAL_API_ADMIN_TOKEN = "test-admin-token";
  delete process.env.DATABASE_URL;
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/admin/database-check/verify`, { headers: { authorization: "Bearer test-admin-token" } });
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.status, "not_configured");
      assert.equal(JSON.stringify(body).includes("postgres"), true);
      assert.equal(JSON.stringify(body).includes("DATABASE_URL"), false);
    });
  } finally {
    if (previous.admin === undefined) delete process.env.SOCIAL_API_ADMIN_TOKEN;
    else process.env.SOCIAL_API_ADMIN_TOKEN = previous.admin;
    if (previous.database === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous.database;
  }
});

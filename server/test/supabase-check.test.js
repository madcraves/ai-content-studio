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

test("Supabase check rejects requests without the admin token", async () => {
  const previous = process.env.SOCIAL_API_ADMIN_TOKEN;
  delete process.env.SOCIAL_API_ADMIN_TOKEN;
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/admin/supabase-check`);
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json().then((body) => body.error), "unauthorized");
    });
  } finally {
    if (previous === undefined) delete process.env.SOCIAL_API_ADMIN_TOKEN;
    else process.env.SOCIAL_API_ADMIN_TOKEN = previous;
  }
});

test("Supabase check reports missing Supabase configuration without leaking details", async () => {
  const previous = {
    admin: process.env.SOCIAL_API_ADMIN_TOKEN,
    url: process.env.SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
  process.env.SOCIAL_API_ADMIN_TOKEN = "test-admin-token";
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/admin/supabase-check`, {
        headers: { authorization: "Bearer test-admin-token" },
      });
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.status, "not_configured");
      assert.equal(JSON.stringify(body).includes("SERVICE_ROLE_KEY"), false);
    });
  } finally {
    if (previous.admin === undefined) delete process.env.SOCIAL_API_ADMIN_TOKEN;
    else process.env.SOCIAL_API_ADMIN_TOKEN = previous.admin;
    if (previous.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previous.url;
    if (previous.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previous.key;
  }
});

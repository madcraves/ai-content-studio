import { randomUUID } from "node:crypto";
import pg from "pg";
import { createSupabaseAdminClient } from "../db.js";
import { deviceUserFromRequest, registerDevice } from "./device-auth.js";

const { Pool } = pg;
const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

function send(response, status, payload, requestId) {
  const body = JSON.stringify({ ...payload, request_id: requestId });
  response.writeHead(status, { ...jsonHeaders, "content-length": Buffer.byteLength(body), "x-request-id": requestId });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16_384) throw new Error("request_body_too_large");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new Error("invalid_json"); }
}

function pool() {
  if (!process.env.DATABASE_URL) throw new Error("database_not_configured");
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
    max: 3, connectionTimeoutMillis: 8000, idleTimeoutMillis: 1000,
  });
}

function accessToken(request) {
  const header = request.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function userFromRequest(request) {
  return deviceUserFromRequest(request);
}

async function ensureAgency(client, authUser) {
  const email = String(authUser.email).trim().toLowerCase();
  let found = await client.query("SELECT id FROM users WHERE email_normalized = $1 LIMIT 1", [email]);
  let userId = found.rows[0]?.id;
  if (!userId) {
    const created = await client.query(
      "INSERT INTO users (email, display_name, email_verified_at) VALUES ($1,$2,$3) RETURNING id",
      [email, String(authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0]).slice(0,120), authUser.email_confirmed_at ? new Date(authUser.email_confirmed_at) : null],
    );
    userId = created.rows[0].id;
  }
  const membership = await client.query(
    "SELECT agency_id, role FROM agency_memberships WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1",
    [userId],
  );
  let agencyId = membership.rows[0]?.agency_id;
  let role = membership.rows[0]?.role;
  if (!agencyId) {
    agencyId = randomUUID();
    await client.query("SELECT set_config('app.current_agency_id', $1, true)", [agencyId]);
    const base = email.split("@")[0].replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0,32) || "agency";
    const slug = base + "-" + randomUUID().slice(0,8);
    await client.query("INSERT INTO agencies (id, name, slug) VALUES ($1,$2,$3)", [agencyId, String(authUser.user_metadata?.agency_name || authUser.user_metadata?.full_name || base).slice(0,120), slug]);
    await client.query("INSERT INTO agency_memberships (agency_id, user_id, role) VALUES ($1,$2,'owner')", [agencyId, userId]);
    role = "owner";
  } else {
    await client.query("SELECT set_config('app.current_agency_id', $1, true)", [agencyId]);
  }
  return { userId, agencyId, email, role };
}

export async function handleCloudApi(request, response, pathname, requestId) {
  const route = pathname;
  const supported = new Set([
    "/api/v1/device/register",
    "/api/v1/cloud/workspaces",
    "/api/v1/cloud/workspaces/sync",
  ]);
  const accountMatch = route.match(/^\/api\/v1\/cloud\/workspaces\/([0-9a-f-]{36})\/accounts$/i);
  const disconnectMatch = route.match(/^\/api\/v1\/cloud\/connections\/([0-9a-f-]{36})$/i);
  if (!supported.has(route) && !accountMatch && !disconnectMatch) return false;

  if (route === "/api/v1/device/register") {
    return registerDevice(request, response, requestId, readJson, send);
  }

  if (route === "/api/v1/auth/login" || route === "/api/v1/auth/refresh") {
    if (request.method !== "POST") { response.setHeader("allow","POST"); send(response,405,{error:"method_not_allowed"},requestId); return true; }
    try {
      const input = await readJson(request);
      const auth = createSupabaseAdminClient().auth;
      const result = route.endsWith("/login")
        ? await auth.signInWithPassword({ email: String(input.email || "").trim(), password: String(input.password || "") })
        : await auth.refreshSession({ refresh_token: String(input.refresh_token || "") });
      if (result.error || !result.data?.session) { send(response,401,{error:"invalid_credentials"},requestId); return true; }
      const session = result.data.session;
      send(response,200,{ok:true,access_token:session.access_token,refresh_token:session.refresh_token,expires_at:session.expires_at,user:{id:result.data.user.id,email:result.data.user.email}},requestId);
    } catch (error) { send(response,400,{error:error.message === "request_body_too_large" ? error.message : "invalid_request"},requestId); }
    return true;
  }

  if (request.method !== "GET" && request.method !== "POST" && request.method !== "DELETE") {
    response.setHeader("allow", route.endsWith("/accounts") || route.endsWith("/workspaces") ? "GET" : "POST, DELETE");
    send(response,405,{error:"method_not_allowed"},requestId); return true;
  }

  const authUser = await userFromRequest(request);
  if (!authUser) { send(response,401,{error:"authentication_required"},requestId); return true; }

  const db = pool();
  try {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const tenant = await ensureAgency(client, authUser);

      if (route === "/api/v1/cloud/workspaces" && request.method === "GET") {
        const result = await client.query(
          "SELECT id, local_device_id, local_workspace_id, name, category, created_at, updated_at FROM client_workspaces WHERE agency_id = $1 ORDER BY created_at ASC",
          [tenant.agencyId],
        );
        await client.query("COMMIT");
        send(response,200,{ok:true,agency_id:tenant.agencyId,workspaces:result.rows},requestId); return true;
      }

      if (route === "/api/v1/cloud/workspaces/sync" && request.method === "POST") {
        const input = await readJson(request);
        const localId = Number(input.local_workspace_id);
        const deviceId = String(input.machine_id || "").trim().slice(0,128);
        const name = String(input.name || "").trim().slice(0,160);
        const category = String(input.category || "").trim().slice(0,120);
        if (!Number.isSafeInteger(localId) || localId <= 0 || deviceId.length < 8 || !name) {
          await client.query("ROLLBACK"); send(response,400,{error:"invalid_workspace"},requestId); return true;
        }
        let result = await client.query(
          "SELECT id FROM client_workspaces WHERE agency_id = $1 AND local_device_id = $2 AND local_workspace_id = $3 LIMIT 1",
          [tenant.agencyId,deviceId,localId],
        );
        if (result.rows[0]) {
          result = await client.query(
            "UPDATE client_workspaces SET name=$4, category=$5, updated_at=now() WHERE agency_id=$1 AND id=$2 AND local_device_id=$3 RETURNING id, local_device_id, local_workspace_id, name, category",
            [tenant.agencyId,result.rows[0].id,deviceId,name,category],
          );
        } else {
          result = await client.query(
            "INSERT INTO client_workspaces (agency_id, local_device_id, local_workspace_id, name, category, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, local_device_id, local_workspace_id, name, category",
            [tenant.agencyId,deviceId,localId,name,category,tenant.userId],
          );
        }
        await client.query("COMMIT");
        send(response,200,{ok:true,workspace:result.rows[0]},requestId); return true;
      }

      if (accountMatch && request.method === "GET") {
        const workspaceId = accountMatch[1];
        const access = await client.query("SELECT id FROM client_workspaces WHERE id=$1 AND agency_id=$2", [workspaceId,tenant.agencyId]);
        if (!access.rowCount) { await client.query("ROLLBACK"); send(response,404,{error:"workspace_not_found"},requestId); return true; }
        const accounts = await client.query(
          "SELECT id, platform, external_account_id, account_name, account_type, status, granted_scopes, connected_at, token_expires_at, last_error FROM social_connections WHERE agency_id=$1 AND workspace_id=$2 ORDER BY platform, account_name",
          [tenant.agencyId,workspaceId],
        );
        await client.query("COMMIT");
        send(response,200,{ok:true,accounts:accounts.rows},requestId); return true;
      }

      if (disconnectMatch && request.method === "DELETE") {
        if (!["owner", "admin", "manager"].includes(tenant.role)) {
          await client.query("ROLLBACK"); send(response,403,{error:"insufficient_role"},requestId); return true;
        }
        const connectionId = disconnectMatch[1];
        const result = await client.query(
          "UPDATE social_connections SET status='revoked', last_error=NULL, updated_at=now() WHERE id=$1 AND agency_id=$2 RETURNING id",
          [connectionId,tenant.agencyId],
        );
        if (!result.rowCount) { await client.query("ROLLBACK"); send(response,404,{error:"connection_not_found"},requestId); return true; }
        await client.query("DELETE FROM oauth_credentials WHERE connection_id=$1 AND agency_id=$2", [connectionId,tenant.agencyId]);
        await client.query("INSERT INTO audit_events (agency_id, actor_user_id, action, resource_type, resource_id) VALUES ($1,$2,'social_account.disconnected','social_connection',$3)", [tenant.agencyId,tenant.userId,connectionId]);
        await client.query("COMMIT");
        send(response,200,{ok:true,disconnected:true},requestId); return true;
      }

      await client.query("ROLLBACK");
      send(response,405,{error:"method_not_allowed"},requestId); return true;
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>{});
      throw error;
    } finally { client.release(); }
  } catch (error) {
    console.error("Cloud API request failed",{request_id:requestId,code:/^[A-Z0-9]{5}$/.test(String(error?.code||""))?error.code:"CLOUD_API_FAILED"});
    send(response,500,{error:"cloud_api_failed"},requestId); return true;
  } finally { await db.end().catch(()=>{}); }
}

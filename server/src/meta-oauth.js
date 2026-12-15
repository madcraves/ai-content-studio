import {
  createCipheriv, createHash, createHmac, randomBytes, timingSafeEqual,
} from "node:crypto";
import pg from "pg";
import { createSupabaseAdminClient } from "../db.js";

const { Pool } = pg;
const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v22.0";
const REQUIRED_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
];

function json(response, status, payload, requestId) {
  const body = JSON.stringify({ ...payload, request_id: requestId });
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "x-request-id": requestId,
  });
  response.end(body);
}

function html(response, status, title, message, requestId) {
  const safeTitle = String(title).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const safeMessage = String(message).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#18212f"><h1>${safeTitle}</h1><p>${safeMessage}</p><p>You can close this window and return to MadCraves Social Hub.</p><small>Request: ${requestId}</small></body></html>`;
  response.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    "x-request-id": requestId,
  });
  response.end(body);
}

function poolFromEnv() {
  if (!process.env.DATABASE_URL) throw new Error("database_not_configured");
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === "true"
      ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" }
      : undefined,
    max: 2,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 1000,
  });
}

function encryptionKey() {
  const raw = process.env.OAUTH_ENCRYPTION_KEY;
  if (!raw) throw new Error("oauth_encryption_key_not_configured");
  let key;
  try { key = Buffer.from(raw, "base64"); } catch { key = Buffer.alloc(0); }
  if (key.length !== 32) {
    try { key = Buffer.from(raw, "hex"); } catch { key = Buffer.alloc(0); }
  }
  if (key.length !== 32) throw new Error("oauth_encryption_key_invalid");
  return key;
}

function encryptToken(token) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return { ciphertext, nonce, authTag: cipher.getAuthTag() };
}

async function readJson(request, limit = 16_384) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("request_body_too_large");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new Error("invalid_json"); }
}

function bearer(request) {
  const value = request.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

async function authenticatedUser(request) {
  const accessToken = bearer(request);
  if (!accessToken) return null;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data?.user?.email) return null;
  return data.user;
}

async function graph(path, accessToken) {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    const error = new Error(body.error?.type || "meta_api_error");
    error.providerCode = body.error?.code;
    throw error;
  }
  return body;
}

function safeProviderError(error) {
  if (error?.providerCode) return `meta_error_${String(error.providerCode).replace(/[^0-9]/g, "").slice(0, 8)}`;
  return String(error?.message || "oauth_failed").replace(/[^a-z0-9_]/gi, "_").slice(0, 64);
}

export async function handleMetaOAuth(request, response, pathname, requestId) {
  if (pathname !== "/api/v1/oauth/meta/start" && pathname !== "/api/v1/oauth/meta/callback") return false;

  if (pathname.endsWith("/start") && request.method !== "POST") {
    response.setHeader("allow", "POST");
    json(response, 405, { error: "method_not_allowed" }, requestId);
    return true;
  }
  if (pathname.endsWith("/callback") && request.method !== "GET") {
    response.setHeader("allow", "GET");
    json(response, 405, { error: "method_not_allowed" }, requestId);
    return true;
  }

  const appId = process.env.META_APP_ID || "30143342175257701";
  const appSecret = process.env.META_APP_SECRET;
  const redirectUri = process.env.META_REDIRECT_URI;
  if (!appSecret || !redirectUri || !process.env.OAUTH_ENCRYPTION_KEY) {
    const missing = !appSecret ? "meta_app_secret_not_configured"
      : !redirectUri ? "meta_redirect_uri_not_configured"
      : "oauth_encryption_key_not_configured";
    if (pathname.endsWith("/callback")) html(response, 503, "Meta connection not configured", "The Social Hub administrator must finish the secure server configuration.", requestId);
    else json(response, 503, { error: missing }, requestId);
    return true;
  }

  const pool = poolFromEnv();
  try {
    if (pathname.endsWith("/start")) {
      let input;
      try { input = await readJson(request); }
      catch (error) { json(response, 400, { error: error.message }, requestId); return true; }
      const user = await authenticatedUser(request);
      if (!user) { json(response, 401, { error: "authentication_required" }, requestId); return true; }
      const workspaceId = String(input?.workspace_id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
        json(response, 400, { error: "invalid_workspace_id" }, requestId); return true;
      }
      const client = await pool.connect();
      let member;
      try {
        const found = await client.query(
          `SELECT u.id AS user_id, m.agency_id, w.id AS workspace_id
           FROM users u
           JOIN agency_memberships m ON m.user_id = u.id
           JOIN client_workspaces w ON w.agency_id = m.agency_id
           WHERE u.email_normalized = lower(trim($1)) AND w.id = $2 AND m.role IN ('owner','admin','manager')
           ORDER BY m.created_at ASC LIMIT 1`,
          [user.email, workspaceId],
        );
        member = found.rows[0];
      } finally { client.release(); }
      if (!member) { json(response, 403, { error: "workspace_access_denied" }, requestId); return true; }

      const state = randomBytes(32).toString("base64url");
      const stateHash = createHash("sha256").update(state).digest("hex");
      await pool.query("DELETE FROM private.meta_oauth_states WHERE expires_at < now()");
      await pool.query(
        "INSERT INTO private.meta_oauth_states (state_hash, agency_id, workspace_id, user_id, expires_at) VALUES ($1,$2,$3,$4,now() + interval '10 minutes')",
        [stateHash, member.agency_id, member.workspace_id, member.user_id],
      );
      const authorize = new URL("https://www.facebook.com/" + GRAPH_VERSION + "/dialog/oauth");
      authorize.searchParams.set("client_id", appId);
      authorize.searchParams.set("redirect_uri", redirectUri);
      authorize.searchParams.set("state", state);
      authorize.searchParams.set("response_type", "code");
      authorize.searchParams.set("scope", REQUIRED_SCOPES.join(","));
      authorize.searchParams.set("auth_type", "rerequest");
      json(response, 200, { ok: true, authorization_url: authorize.toString(), expires_in: 600 }, requestId);
      return true;
    }

    const url = new URL(request.url || "/", "https://social-api.madcraves.com");
    const providerError = url.searchParams.get("error");
    if (providerError) {
      html(response, 400, "Meta authorization cancelled", "Meta did not grant access. Return to Social Hub and try again if needed.", requestId);
      return true;
    }
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state || code.length > 4096 || state.length > 256) {
      html(response, 400, "Invalid Meta callback", "The authorization response was incomplete or invalid. Start the connection again.", requestId);
      return true;
    }
    const stateHash = createHash("sha256").update(state).digest("hex");
    const consumed = await pool.query(
      "DELETE FROM private.meta_oauth_states WHERE state_hash = $1 AND expires_at > now() RETURNING agency_id, workspace_id, user_id",
      [stateHash],
    );
    const oauthState = consumed.rows[0];
    if (!oauthState) {
      html(response, 400, "Meta session expired", "This one-time authorization request has expired or was already used. Start again from Social Hub.", requestId);
      return true;
    }

    const tokenUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);
    const tokenResponse = await fetch(tokenUrl, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    const shortToken = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !shortToken.access_token) throw new Error("meta_code_exchange_failed");

    const longUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", appId);
    longUrl.searchParams.set("client_secret", appSecret);
    longUrl.searchParams.set("fb_exchange_token", shortToken.access_token);
    const longResponse = await fetch(longUrl, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    const longToken = await longResponse.json().catch(() => ({}));
    if (!longResponse.ok || !longToken.access_token) throw new Error("meta_long_lived_token_exchange_failed");

    const permissionData = await graph("me/permissions", longToken.access_token);
    const grantedScopes = (Array.isArray(permissionData.data) ? permissionData.data : [])
      .filter((permission) => permission.status === "granted")
      .map((permission) => permission.permission);
    const pages = await graph("me/accounts?fields=id,name,access_token,instagram_business_account{id,username}", longToken.access_token);
    const connected = [];
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.current_agency_id', $1, true)", [oauthState.agency_id]);
      for (const page of (Array.isArray(pages.data) ? pages.data : [])) {
        if (!page.id || !page.access_token) continue;
        const linkedInstagram = page.instagram_business_account;
        const targets = [{ platform: "facebook", id: String(page.id), name: String(page.name || "Facebook Page"), type: "page" }];
        if (linkedInstagram?.id) targets.push({ platform: "instagram", id: String(linkedInstagram.id), name: String(linkedInstagram.username || page.name || "Instagram Professional"), type: "professional" });
        for (const target of targets) {
          const saved = await client.query(
            `INSERT INTO social_connections
              (agency_id, workspace_id, platform, external_account_id, account_name, account_type, status, granted_scopes, token_expires_at, connected_at, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,'connected',$7,$8,now(),now())
             ON CONFLICT (agency_id, platform, external_account_id) DO UPDATE SET
              workspace_id = EXCLUDED.workspace_id, account_name = EXCLUDED.account_name,
              account_type = EXCLUDED.account_type, status = 'connected',
              granted_scopes = EXCLUDED.granted_scopes, token_expires_at = EXCLUDED.token_expires_at,
              connected_at = now(), last_error = NULL, updated_at = now()
             RETURNING id`,
            [oauthState.agency_id, oauthState.workspace_id, target.platform, target.id, target.name, target.type, grantedScopes, Number.isFinite(Number(longToken.expires_in)) ? new Date(Date.now() + Number(longToken.expires_in) * 1000) : null],
          );
          const encrypted = encryptToken(page.access_token);
          await client.query(
            `INSERT INTO oauth_credentials
              (agency_id, connection_id, access_token_ciphertext, encryption_key_version, nonce, auth_tag, updated_at)
             VALUES ($1,$2,$3,'v1',$4,$5,now())
             ON CONFLICT (connection_id) DO UPDATE SET
              access_token_ciphertext = EXCLUDED.access_token_ciphertext,
              encryption_key_version = EXCLUDED.encryption_key_version,
              nonce = EXCLUDED.nonce, auth_tag = EXCLUDED.auth_tag, updated_at = now()`,
            [oauthState.agency_id, saved.rows[0].id, encrypted.ciphertext, encrypted.nonce, encrypted.authTag],
          );
          connected.push({ platform: target.platform, account_name: target.name });
        }
      }
      await client.query(
        "INSERT INTO audit_events (agency_id, actor_user_id, action, resource_type, metadata) VALUES ($1,$2,'social_account.connected','meta_oauth',$3::jsonb)",
        [oauthState.agency_id, oauthState.user_id, JSON.stringify({ platforms: [...new Set(connected.map((item) => item.platform))], account_count: connected.length })],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }

    const summary = connected.length
      ? `Connected ${connected.length} account profile(s): ${connected.map((item) => item.account_name + " (" + item.platform + ")").join(", ")}.`
      : "Authorization succeeded, but no Facebook Pages with eligible access were returned. Check that the Facebook profile manages a Page and that the linked Instagram account is Professional.";
    html(response, 200, "Meta connection complete", summary, requestId);
    return true;
  } catch (error) {
    const safeCode = safeProviderError(error);
    console.error("Meta OAuth request failed", { request_id: requestId, code: safeCode });
    if (pathname.endsWith("/callback")) html(response, 502, "Meta connection failed", "The account could not be connected. Return to Social Hub, check the server configuration and try again.", requestId);
    else json(response, 502, { error: safeCode }, requestId);
    return true;
  } finally {
    await pool.end().catch(() => {});
  }
}

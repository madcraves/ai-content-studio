import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { createSupabaseAdminClient } from "../db.js";
import pg from "pg";
import { runMigrations } from "./migrate.js";
import { handleMetaOAuth } from "./meta-oauth.js";
import { handleCloudApi } from "./cloud-api.js";
const { Pool } = pg;

const serviceName = "MadCraves Social API";
const serviceVersion = "0.5.0";
const healthPaths = new Set(["/", "/health", "/api/v1/health"]);
const supabaseCheckPath = "/api/v1/admin/supabase-check";
const supabaseCheckFallbackPath = "/admin/supabase-check/verify";
const supabaseCheckUiPath = "/admin/supabase-check";
const postgresCheckPath = "/admin/database-check/verify";
const postgresMigratePath = "/admin/database-migrations/run";

function sendJson(request, response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "x-request-id": request.requestId,
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

function hasValidAdminToken(request) {
  const expected = process.env.SOCIAL_API_ADMIN_TOKEN;
  const supplied = request.headers.authorization?.startsWith("Bearer ")
    ? request.headers.authorization.slice(7)
    : "";
  if (!expected || !supplied) return false;

  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length
    && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export function createSocialApiServer() {
  return createServer(async (request, response) => {
    request.requestId = randomUUID();

    let pathname;
    try {
      pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    } catch {
      return sendJson(request, response, 400, {
        error: "bad_request",
        request_id: request.requestId,
      });
    }

    if (pathname.startsWith("/api/v1/auth/") || pathname.startsWith("/api/v1/device/") || pathname.startsWith("/api/v1/cloud/")) {
      if (await handleCloudApi(request, response, pathname, request.requestId)) return;
    }

    if (pathname === "/api/v1/oauth/meta/start" || pathname === "/api/v1/oauth/meta/callback") {
      if (await handleMetaOAuth(request, response, pathname, request.requestId)) return;
    }

    if (request.method !== "GET" && request.method !== "HEAD" && !(request.method === "POST" && pathname === postgresMigratePath)) {
      response.setHeader("allow", pathname === postgresMigratePath ? "GET, HEAD, POST" : "GET, HEAD");
      return sendJson(request, response, 405, {
        error: "method_not_allowed",
        request_id: request.requestId,
      });
    }

    if (pathname === supabaseCheckUiPath && request.method === "GET") {
      const nonce = randomBytes(16).toString("base64");
      const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MadCraves Supabase Verification</title>
<style>
body{font:16px system-ui,sans-serif;max-width:560px;margin:12vh auto;padding:24px;color:#18212f;background:#f6f8fb}
main{background:white;padding:28px;border:1px solid #dce3ed;border-radius:14px}
label{display:block;font-weight:600;margin:18px 0 8px}
input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #aab6c5;border-radius:8px;font:inherit}
button{margin-top:16px;padding:12px 18px;border:0;border-radius:8px;background:#155eef;color:white;font-weight:600;cursor:pointer}
#result{margin-top:18px;padding:12px;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere}
small{color:#536174}
</style>
</head>
<body><main>
<h1>Supabase connection test</h1>
<p>Enter the admin token configured in Hostinger. It is sent only in an HTTPS authorization header and is not saved in this page.</p>
<form id="check-form" autocomplete="off">
<label for="token">Social API Admin Token</label>
<input id="token" type="text" name="social_api_admin_token" autocomplete="off" autocapitalize="off" spellcheck="false" required style="-webkit-text-security:disc">
<button id="submit" type="submit">Verify Connection</button>
</form>
<div id="result" role="status" aria-live="polite"></div>
<small>For security, close this page after the test. Never share your token.</small>
</main>
<script nonce="${nonce}">
document.getElementById("check-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.getElementById("token");
  const button = document.getElementById("submit");
  const result = document.getElementById("result");
  const token = input.value;
  input.value = "";
  button.disabled = true;
  result.textContent = "Checking Supabase connection...";
  try {
    const response = await fetch("/admin/supabase-check/verify", {
      method: "GET",
      headers: { "Authorization": "Bearer " + token },
      cache: "no-store",
      credentials: "same-origin"
    });
    const body = await response.json();
    if (!response.ok || body.status !== "connected") {
      result.textContent = "Supabase Auth failed: " + (body.error || body.status || "unknown_error") + " (HTTP " + response.status + ")";
      return;
    }
    const databaseResponse = await fetch("/admin/database-check/verify", {
      method: "GET",
      headers: { "Authorization": "Bearer " + token },
      cache: "no-store",
      credentials: "same-origin"
    });
    const database = await databaseResponse.json();
    result.textContent = "Supabase Auth: CONNECTED\\nPostgreSQL: " + (database.status || "unknown") +
      (database.migrations_applied !== undefined ? "\\nMigrations applied: " + database.migrations_applied : "") +
      (database.error ? "\\nDetails: " + database.error : "") +
      (database.error_code ? "\\nDiagnostic code: " + database.error_code : "");
    if (database.status === "connected") {
      const migrateButton = document.createElement("button");
      migrateButton.type = "button";
      migrateButton.textContent = "Apply database updates";
      migrateButton.style.marginLeft = "8px";
      migrateButton.addEventListener("click", async () => {
        migrateButton.disabled = true;
        migrateButton.textContent = "Applying database setup...";
        try {
          const migrationResponse = await fetch("/admin/database-migrations/run", {
            method: "POST",
            headers: { "Authorization": "Bearer " + token },
            cache: "no-store",
            credentials: "same-origin"
          });
          const migration = await migrationResponse.json();
          result.textContent += migrationResponse.ok
            ? "\\nDatabase setup complete. Migrations applied: " + migration.migrations_applied
            : "\\nDatabase setup failed: " + (migration.error || "unknown_error") + (migration.error_code ? " (" + migration.error_code + ")" : "");
          if (migrationResponse.ok) migrateButton.remove();
          else { migrateButton.disabled = false; migrateButton.textContent = "Retry database setup"; }
        } catch {
          result.textContent += "\\nCould not reach the migration endpoint. Please retry.";
          migrateButton.disabled = false;
          migrateButton.textContent = "Retry database setup";
        }
      });
      result.appendChild(document.createTextNode("\\n"));
      result.appendChild(migrateButton);
    }
  } catch {
    result.textContent = "Could not reach the API. Check deployment and try again.";
  } finally {
    button.disabled = false;
  }
});
</script>
</body></html>`;
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-length": Buffer.byteLength(html),
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY",
        "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
        "x-request-id": request.requestId,
      });
      return response.end(request.method === "HEAD" ? undefined : html);
    }

    if (pathname === postgresMigratePath && request.method === "POST") {
      if (!hasValidAdminToken(request)) return sendJson(request, response, 401, { error: "unauthorized", request_id: request.requestId });
      if (!process.env.DATABASE_URL) return sendJson(request, response, 503, { ok: false, error: "database_url_not_configured", request_id: request.requestId });
      const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
        max: 1,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: 1000,
        statement_timeout: 30000,
      });
      try {
        await runMigrations(pool);
        const result = await pool.query("SELECT name, applied_at FROM public.schema_migrations ORDER BY name");
        return sendJson(request, response, 200, {
          ok: true,
          status: "migrations_applied",
          migrations_applied: result.rowCount,
          migrations: result.rows.map((row) => ({ name: row.name, applied_at: row.applied_at })),
          request_id: request.requestId,
        });
      } catch (error) {
        const errorCode = typeof error?.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "MIGRATION_FAILED";
        console.error("Protected database migration failed", { code: errorCode, message: String(error?.message ?? "unknown").slice(0, 180) });
        return sendJson(request, response, 500, { ok: false, status: "migration_failed", error: "database_migration_failed", error_code: errorCode, request_id: request.requestId });
      } finally {
        await pool.end();
      }
    }

    if (healthPaths.has(pathname)) {
      return sendJson(request, response, 200, {
        ok: true,
        service: serviceName,
        status: "online",
        version: serviceVersion,
        timestamp: new Date().toISOString(),
        request_id: request.requestId,
      });
    }

    if (pathname === supabaseCheckPath || pathname === supabaseCheckFallbackPath) {
      if (!hasValidAdminToken(request)) {
        return sendJson(request, response, 401, {
          error: "unauthorized",
          request_id: request.requestId,
        });
      }

      try {
        const supabase = createSupabaseAdminClient();
        const { error } = await supabase.auth.admin.listUsers({
          page: 1,
          perPage: 1,
        });
        if (error) throw error;

        return sendJson(request, response, 200, {
          ok: true,
          service: serviceName,
          database: "supabase",
          status: "connected",
          request_id: request.requestId,
        });
      } catch (error) {
        const configurationError = error.message?.includes("Supabase is not configured");
        return sendJson(request, response, configurationError ? 503 : 502, {
          ok: false,
          database: "supabase",
          status: configurationError ? "not_configured" : "connection_failed",
          error: configurationError ? "supabase_not_configured" : "supabase_unavailable",
          request_id: request.requestId,
        });
      }
    }

    if (pathname === postgresCheckPath) {
      if (!hasValidAdminToken(request)) return sendJson(request, response, 401, { error: "unauthorized", request_id: request.requestId });
      if (!process.env.DATABASE_URL) return sendJson(request, response, 503, { ok: false, database: "postgresql", status: "not_configured", error: "database_url_not_configured", request_id: request.requestId });
      const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined, max: 1, connectionTimeoutMillis: 8000, idleTimeoutMillis: 1000 });
      try {
        const result = await pool.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS migrations_table_exists");
        let migrationsApplied = 0;
        if (result.rows[0].migrations_table_exists) {
          const migrationResult = await pool.query("SELECT count(*)::int AS count FROM public.schema_migrations");
          migrationsApplied = migrationResult.rows[0].count;
        }
        return sendJson(request, response, 200, { ok: true, database: "postgresql", status: "connected", migrations_table_exists: result.rows[0].migrations_table_exists, migrations_applied: migrationsApplied, request_id: request.requestId });
      } catch (error) {
        // Log only PostgreSQL's structured error code; never log the connection string or credentials.
        const errorCode = typeof error?.code === "string" && /^[A-Z0-9]{5}$/.test(error.code)
          ? error.code
          : "UNKNOWN";
        console.error("PostgreSQL readiness check failed", { code: errorCode, message: String(error?.message ?? "unknown").slice(0, 180) });
        const safeErrors = {
          "28P01": "authentication_failed",
          "3D000": "database_not_found",
          "28000": "connection_not_authorized",
          "42501": "permission_denied",
          "53300": "too_many_connections",
          "08001": "connection_rejected",
          "08006": "connection_lost",
          "ENOTFOUND": "database_host_not_found",
          "ECONNREFUSED": "connection_refused",
          "ETIMEDOUT": "connection_timeout",
          "SELF_SIGNED_CERT_IN_CHAIN": "ssl_certificate_error",
          "CERT_HAS_EXPIRED": "ssl_certificate_expired"
        };
        return sendJson(request, response, 502, { ok: false, database: "postgresql", status: "connection_failed", error: safeErrors[errorCode] ?? "postgresql_unavailable", error_code: errorCode, request_id: request.requestId });
      } finally { await pool.end(); }
    }

    if (pathname === "/admin/schema-check/verify") {
      if (!hasValidAdminToken(request)) return sendJson(request, response, 401, { error: "unauthorized", request_id: request.requestId });
      if (!process.env.DATABASE_URL) return sendJson(request, response, 503, { ok: false, status: "not_configured", error: "database_url_not_configured", request_id: request.requestId });

      const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
        max: 1,
        connectionTimeoutMillis: 8000,
        idleTimeoutMillis: 1000,
      });
      const requiredTables = [
        "users", "agencies", "agency_memberships", "auth_sessions",
        "client_workspaces", "brands", "social_connections",
        "oauth_credentials", "content_posts", "post_targets", "audit_events",
        "content_folders", "content_items", "content_revisions", "media_assets",
        "content_item_media", "content_tags", "content_item_tags",
      ];
      const tenantTables = [
        "agencies", "agency_memberships", "client_workspaces", "brands",
        "social_connections", "oauth_credentials", "content_posts",
        "post_targets", "audit_events", "content_folders", "content_items",
        "content_revisions", "media_assets", "content_item_media",
        "content_tags", "content_item_tags",
      ];
      try {
        const tableResult = await pool.query(
          "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])",
          [requiredTables],
        );
        const existingTables = new Set(tableResult.rows.map((row) => row.tablename));
        const missingTables = requiredTables.filter((name) => !existingTables.has(name));
        const rlsResult = await pool.query(
          "SELECT c.relname AS tablename, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced, EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = 'tenant_isolation') AS tenant_policy_exists FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1::text[])",
          [tenantTables],
        );
        const rlsProblems = [];
        for (const table of rlsResult.rows) {
          if (!table.rls_enabled) rlsProblems.push({ table: table.tablename, issue: "rls_not_enabled" });
          if (!table.rls_forced) rlsProblems.push({ table: table.tablename, issue: "rls_not_forced" });
          if (!table.tenant_policy_exists) rlsProblems.push({ table: table.tablename, issue: "tenant_policy_missing" });
        }
        const healthy = missingTables.length === 0 && rlsProblems.length === 0 && rlsResult.rowCount === tenantTables.length;
        return sendJson(request, response, healthy ? 200 : 409, {
          ok: healthy,
          status: healthy ? "schema_ready" : "schema_incomplete",
          tables_found: requiredTables.length - missingTables.length,
          tables_required: requiredTables.length,
          missing_tables: missingTables,
          tenant_rls_checked: rlsResult.rowCount,
          rls_problems: rlsProblems,
          request_id: request.requestId,
        });
      } catch (error) {
        const errorCode = typeof error?.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "UNKNOWN";
        console.error("Social schema verification failed", { code: errorCode, message: String(error?.message ?? "unknown").slice(0, 180) });
        return sendJson(request, response, 502, { ok: false, status: "verification_failed", error: "schema_verification_failed", error_code: errorCode, request_id: request.requestId });
      } finally {
        await pool.end();
      }
    }

    return sendJson(request, response, 404, {
      error: "not_found",
      request_id: request.requestId,
    });
  });
}

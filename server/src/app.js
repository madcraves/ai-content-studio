import { randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { createSupabaseAdminClient } from "../db.js";

const serviceName = "MadCraves Social API";
const serviceVersion = "0.4.0";
const healthPaths = new Set(["/", "/health", "/api/v1/health"]);
const supabaseCheckPath = "/api/v1/admin/supabase-check";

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

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("allow", "GET, HEAD");
      return sendJson(request, response, 405, {
        error: "method_not_allowed",
        request_id: request.requestId,
      });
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

    if (pathname === supabaseCheckPath) {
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

    return sendJson(request, response, 404, {
      error: "not_found",
      request_id: request.requestId,
    });
  });
}

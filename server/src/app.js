import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const serviceName = "MadCraves Social API";
const serviceVersion = "0.2.0";
const healthPaths = new Set(["/", "/health", "/api/v1/health"]);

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

export function createSocialApiServer() {
  return createServer((request, response) => {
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

    return sendJson(request, response, 404, {
      error: "not_found",
      request_id: request.requestId,
    });
  });
}

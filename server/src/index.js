import { createServer } from "node:http";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const host = "0.0.0.0";
const serviceName = "MadCraves Social API";

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  response.end(JSON.stringify(payload));
}

const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("allow", "GET, HEAD");
    return sendJson(response, 405, { error: "method_not_allowed" });
  }

  if (pathname === "/" || pathname === "/health" || pathname === "/api/v1/health") {
    return sendJson(response, 200, {
      ok: true,
      service: serviceName,
      status: "online",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
    });
  }

  return sendJson(response, 404, { error: "not_found", path: pathname });
});

server.listen(port, host, () => {
  console.log(`${serviceName} listening on ${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}

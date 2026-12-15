import { createHash, timingSafeEqual } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
function pool() {
  if (!process.env.DATABASE_URL) throw new Error("database_not_configured");
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
    max: 2, connectionTimeoutMillis: 8000, idleTimeoutMillis: 1000,
  });
}
const digest = (value) => createHash("sha256").update(value, "utf8").digest("hex");
function bearer(request) {
  const value = request.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

export async function registerDevice(request, response, requestId, readJson, send) {
  if (request.method !== "POST") {
    response.setHeader("allow", "POST");
    send(response, 405, { error: "method_not_allowed" }, requestId);
    return true;
  }
  let input;
  try { input = await readJson(request); }
  catch { send(response, 400, { error: "invalid_request" }, requestId); return true; }
  const token = String(input?.device_token || "");
  const label = String(input?.device_label || "MadCraves AI Content Studio").trim().slice(0, 100);
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) {
    send(response, 400, { error: "invalid_device_credential" }, requestId);
    return true;
  }
  const db = pool();
  try {
    const tokenHash = digest(token);
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      let found = await client.query(
        "SELECT d.id, d.user_id FROM private.device_credentials d WHERE d.token_hash=$1 AND d.revoked_at IS NULL FOR UPDATE",
        [tokenHash],
      );
      let userId;
      let credentialId;
      if (found.rowCount) {
        ({ id: credentialId, user_id: userId } = found.rows[0]);
        await client.query("UPDATE private.device_credentials SET last_seen_at=now(), device_label=$2 WHERE id=$1", [credentialId, label]);
      } else {
        const user = await client.query(
          "INSERT INTO public.users (email, display_name, email_verified_at) VALUES ($1,$2,now()) RETURNING id",
          [`device-${tokenHash.slice(0, 32)}@devices.madcraves.invalid`, label],
        );
        userId = user.rows[0].id;
        const device = await client.query(
          "INSERT INTO private.device_credentials (user_id, token_hash, device_label, last_seen_at) VALUES ($1,$2,$3,now()) RETURNING id",
          [userId, tokenHash, label],
        );
        credentialId = device.rows[0].id;
      }
      await client.query("COMMIT");
      send(response, 200, { ok: true, device_id: credentialId, user_id: userId }, requestId);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally { client.release(); }
  } catch (error) {
    console.error("Device registration failed", { request_id: requestId, code: /^[A-Z0-9]{5}$/.test(String(error?.code || "")) ? error.code : "DEVICE_REGISTRATION_FAILED" });
    send(response, 503, { error: "device_registration_unavailable" }, requestId);
  } finally { await db.end().catch(() => {}); }
  return true;
}

export async function deviceUserFromRequest(request) {
  const token = bearer(request);
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(token)) return null;
  const db = pool();
  try {
    const result = await db.query(
      `SELECT u.id, u.email, d.id AS device_credential_id
       FROM private.device_credentials d
       JOIN public.users u ON u.id=d.user_id
       WHERE d.token_hash=$1 AND d.revoked_at IS NULL
       LIMIT 1`,
      [digest(token)],
    );
    if (!result.rowCount) return null;
    await db.query("UPDATE private.device_credentials SET last_seen_at=now() WHERE id=$1", [result.rows[0].device_credential_id]);
    return { id: result.rows[0].id, email: result.rows[0].email, device_credential_id: result.rows[0].device_credential_id, user_metadata: { full_name: "MadCraves Desktop Device" } };
  } finally { await db.end().catch(() => {}); }
}

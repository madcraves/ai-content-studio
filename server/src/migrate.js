import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.join(here, "..", "migrations");

export async function runMigrations(pool) {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [72419031]);
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          name text PRIMARY KEY,
          checksum text NOT NULL,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      const files = (await readdir(migrationsDirectory))
        .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
        .sort();

      for (const name of files) {
        const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
        const checksum = createHash("sha256").update(sql).digest("hex");
        const existing = await client.query(
          "SELECT checksum FROM schema_migrations WHERE name = $1",
          [name],
        );
        if (existing.rowCount) {
          if (existing.rows[0].checksum !== checksum) {
            throw new Error(`Applied migration was modified: ${name}. Add a new migration instead.`);
          }
          continue;
        }

        await client.query("BEGIN");
        try {
          await client.query(sql);
          await client.query(
            "INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)",
            [name, checksum],
          );
          await client.query("COMMIT");
          console.log(`Applied migration: ${name}`);
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        }
      }
      return files.length;
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [72419031]);
    }
  } finally {
    client.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required to run Social API migrations.");
    process.exitCode = 1;
  } else {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === "true"
        ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" }
        : undefined,
      max: 2,
      connectionTimeoutMillis: 10_000,
    });
    try {
      await runMigrations(pool);
      console.log("Database migrations are up to date.");
    } catch (error) {
      console.error("Database migration failed:", error.message);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  }
}

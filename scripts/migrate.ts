import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

// Applies the dashboard schema, then Better Auth's tables. Safe to run on every boot (all statements are idempotent).
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required (bun --env-file=.env.local scripts/migrate.ts)");

const client = new Client({ connectionString: url });
await client.connect();
await client.query("SELECT pg_advisory_lock(727001)");
try {
  for (const file of ["corsair.sql", "schema.sql"]) {
    await client.query(readFileSync(join(import.meta.dirname, "../server/db", file), "utf8"));
    console.log(`applied ${file}`);
  }
} finally {
  await client.query("SELECT pg_advisory_unlock(727001)");
  await client.end();
}

const { getMigrations } = await import("better-auth/db/migration");
const { auth } = await import("../lib/auth");
const { runMigrations, toBeCreated, toBeAdded } = await getMigrations(auth.options);
if (toBeCreated.length || toBeAdded.length) {
  await runMigrations();
  console.log("applied Better Auth migrations");
}
process.exit(0);

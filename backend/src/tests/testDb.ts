import crypto from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

/**
 * Import this first. It creates a separate database for the test file, builds it with
 * the real migrations and points DATABASE_URL at it, so tests never touch real data.
 */
const serverUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!serverUrl) throw new Error("Set TEST_DATABASE_URL to a PostgreSQL server for tests");

const name = `hook_relay_test_${process.pid}_${crypto.randomBytes(4).toString("hex")}`;
const testUrl = new URL(serverUrl);
testUrl.pathname = `/${name}`;

// Set before the first await, because other modules read these while loading.
process.env.DATABASE_URL = testUrl.href;
process.env.JWT_SECRET = "test-only-jwt-secret";
process.env.ENCRYPTION_KEY = "test-only-encryption-key-0123456789";
delete process.env.SMTP_URL;

async function onServer(sql: string) {
  const client = new pg.Client({ connectionString: serverUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

await onServer(`CREATE DATABASE ${name}`);
const client = new pg.Client({ connectionString: testUrl.href });
await client.connect();
const migrations = new URL("../prisma/migrations/", import.meta.url);
for (const entry of readdirSync(migrations, { withFileTypes: true })
  .filter((item) => item.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))) {
  await client.query(readFileSync(new URL(`${entry.name}/migration.sql`, migrations), "utf8"));
}
await client.end();

/** Call this last, after closing every connection. */
export const dropTestDb = () => onServer(`DROP DATABASE ${name} WITH (FORCE)`);

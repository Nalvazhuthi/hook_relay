import { dropTestDb } from "./testDb.ts";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import pool from "../config/db.ts";
import { assertRequiredConfig } from "../config/env.ts";
import { reencryptAllSecrets } from "../services/reencryptSecrets.ts";
import { removeExpiredData } from "../services/retention.ts";
import { decryptSecret, encryptSecret } from "../utils/crypto.ts";

before(async () => {
  await pool.query("INSERT INTO users (id, name, email, password, updated_at) VALUES (1, 'O', 'o@example.com', 'x', NOW())");
  await pool.query("INSERT INTO projects (id, name, slug, user_id, updated_at) VALUES ('p', 'P', 'p', 1, NOW())");
});

after(async () => {
  await pool.end();
  await dropTestDb();
});

const addEndpoint = (id: string, status = "active", url = "https://a.example", secret = "s", previous: string | null = null) =>
  pool.query(
    `INSERT INTO endpoints (id, project_id, url, encrypted_secret, previous_encrypted_secret, status, updated_at)
     VALUES ($1, 'p', $2, $3, $4, $5::"EndpointStatus", NOW())`,
    [id, url, secret, previous, status],
  );
const ids = async (table: string) =>
  (await pool.query(`SELECT id FROM ${table} ORDER BY id`)).rows.map((row) => row.id);

test("old events go, but recent and unfinished ones stay", async () => {
  await addEndpoint("on");
  await addEndpoint("off", "disabled");
  for (const id of ["deleted-unused", "deleted-used"]) {
    await addEndpoint(id, "disabled");
    await pool.query("UPDATE endpoints SET deleted_at = NOW() WHERE id = $1", [id]);
  }
  const add = async (id: string, days: number, endpoint?: string, status?: string) => {
    await pool.query(
      "INSERT INTO events (id, project_id, type, payload, created_at) VALUES ($1, 'p', 't', '{}', NOW() - make_interval(days => $2))",
      [id, days],
    );
    if (!endpoint) return;
    await pool.query(
      `INSERT INTO deliveries (id, event_id, endpoint_id, status, updated_at) VALUES ($1, $1, $2, $3::"DeliveryStatus", NOW())`,
      [id, endpoint, status],
    );
    await pool.query("INSERT INTO delivery_attempts (id, delivery_id, duration_ms) VALUES ($1, $1, 1)", [id]);
  };
  await add("a-recent", 29, "on", "succeeded");
  await add("a-recent-deleted", 29, "deleted-used", "succeeded");
  await add("b-old-unfinished", 31, "on", "pending");
  await add("c-old-done", 31, "on", "succeeded");
  await add("d-old-dead", 31, "on", "dead");
  await add("e-old-paused", 31, "off", "pending");
  await add("f-old-unheard", 31);

  assert.equal((await removeExpiredData(pool, 30)).events, 4);
  const kept = ["a-recent", "a-recent-deleted", "b-old-unfinished"];
  assert.deepEqual(await ids("endpoints"), ["deleted-used", "off", "on"]);
  assert.deepEqual(await ids("events"), kept);
  assert.deepEqual(await ids("deliveries"), kept);
  assert.deepEqual(await ids("delivery_attempts"), kept);
});

test("expired test inboxes go, including ones whose workspace is gone", async () => {
  await pool.query("DELETE FROM endpoints");
  const inbox = async (id: string, expiry: string) => {
    await addEndpoint(`ep-${id}`, "active", `http://localhost:4000/inbox/inb_${id}`);
    await pool.query(
      "INSERT INTO test_inboxes (id, project_id, endpoint_id, expires_at) VALUES ($1, 'p', $2, NOW() + $3::interval)",
      [id, `ep-${id}`, expiry],
    );
  };
  await inbox("live", "1 hour");
  await inbox("expired", "-1 hour");
  // This endpoint stays because of its history, but must not collect new events.
  await inbox("used", "-1 hour");
  for (const id of ["live", "used"]) {
    await pool.query("INSERT INTO subscriptions (id, endpoint_id, event_type) VALUES ($1, $2, 't')", [id, `ep-${id}`]);
  }
  await pool.query("INSERT INTO events (id, project_id, type, payload) VALUES ('u', 'p', 't', '{}')");
  await pool.query("INSERT INTO deliveries (id, event_id, endpoint_id, status, updated_at) VALUES ('u', 'u', 'ep-used', 'succeeded', NOW())");
  // Rows like this exist from before the foreign keys were added.
  await pool.query("ALTER TABLE test_inboxes DISABLE TRIGGER ALL");
  await pool.query("INSERT INTO test_inboxes (id, project_id, endpoint_id, expires_at) VALUES ('orphan', 'gone', 'gone', NOW() - INTERVAL '1 hour')");
  await pool.query("ALTER TABLE test_inboxes ENABLE TRIGGER ALL");

  assert.equal((await removeExpiredData(pool, 30)).inboxes, 3);
  assert.deepEqual(await ids("test_inboxes"), ["live"]);
  assert.deepEqual(await ids("endpoints"), ["ep-live", "ep-used"]);
  assert.deepEqual(await ids("subscriptions"), ["live"]);
});

test("secrets move from the old key to ENCRYPTION_KEY, all or nothing", async () => {
  await pool.query("DELETE FROM endpoints");
  const current = process.env.ENCRYPTION_KEY!;
  const encryptWith = (key: string, text: string) => {
    process.env.ENCRYPTION_KEY = key;
    try {
      return encryptSecret(text);
    } finally {
      process.env.ENCRYPTION_KEY = current;
    }
  };
  await addEndpoint("a", "active", "https://a.example", encryptWith("old-jwt-secret", "one"), encryptWith("old-jwt-secret", "zero"));
  await addEndpoint("b", "active", "https://b.example", encryptSecret("two"));
  await addEndpoint("c", "active", "https://c.example", encryptWith("lost-key", "three"));

  const client = await pool.connect();
  try {
    await assert.rejects(reencryptAllSecrets(client, ["old-jwt-secret"]), /Endpoint c: No configured key/);
    const secrets = async () =>
      (await client.query("SELECT encrypted_secret, previous_encrypted_secret FROM endpoints ORDER BY id")).rows;
    assert.throws(() => decryptSecret("x"), "sanity check");
    await assert.rejects(async () => decryptSecret((await secrets())[0].encrypted_secret));

    await client.query("DELETE FROM endpoints WHERE id = 'c'");
    assert.deepEqual(await reencryptAllSecrets(client, ["old-jwt-secret"]), { total: 2, updated: 1 });
    const [a, b] = await secrets();
    assert.deepEqual([a.encrypted_secret, a.previous_encrypted_secret, b.encrypted_secret].map(decryptSecret), ["one", "zero", "two"]);
    assert.deepEqual(await reencryptAllSecrets(client, []), { total: 2, updated: 0 });
  } finally {
    client.release();
  }
});

test("startup requires a separate, long enough encryption key", () => {
  const key = crypto.randomBytes(32).toString("hex");
  const env = { DATABASE_URL: "x", JWT_SECRET: "j".repeat(32), ENCRYPTION_KEY: key };
  assert.doesNotThrow(() => assertRequiredConfig(env));
  assert.throws(() => assertRequiredConfig({ ...env, ENCRYPTION_KEY: undefined }), /ENCRYPTION_KEY is missing/);
  assert.throws(() => assertRequiredConfig({ ...env, ENCRYPTION_KEY: "short" }), /at least 32/);
  assert.throws(() => assertRequiredConfig({ ...env, ENCRYPTION_KEY: env.JWT_SECRET }), /different/);
});

import { dropTestDb } from "./testDb.ts";
import test, { after, before, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import pg from "pg";
import appPool from "../config/db.ts";
import { ingestEvent } from "../controller/eventController.ts";
import { errorHandler } from "../middleware/errors.ts";
import { useBodyParsers } from "../middleware/bodyParsers.ts";

// Uses a schema without foreign keys, so tests can insert only the rows they need.
const schema = `ingest_test_${process.pid}_${Date.now()}`;
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const testPool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: `-c search_path=${schema}`,
  max: 20,
});
mock.method(appPool, "connect", () => testPool.connect());

let server: Server;
let url: string;

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["events", "endpoints", "subscriptions", "deliveries"]) {
    await admin.query(
      `CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING INDEXES)`,
    );
  }
  await testPool.query(
    `INSERT INTO endpoints (id, project_id, url, encrypted_secret, updated_at)
     VALUES ('ep', 'p1', 'https://example.com', 's', NOW())`,
  );
  await testPool.query(
    "INSERT INTO subscriptions (id, endpoint_id, event_type) VALUES ('s', 'ep', 'order.created')",
  );

  const app = express();
  useBodyParsers(app);
  app.post(
    "/v1/events",
    (req, _res, next) => {
      req.projectId = req.get("x-project") ?? "p1";
      next();
    },
    ingestEvent,
  );
  app.post("/other", (_req, res) => void res.sendStatus(200));
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await testPool.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
  await dropTestDb();
});

beforeEach(() => testPool.query("TRUNCATE events, deliveries"));

const post = async (
  body: unknown,
  { key, project = "p1", path = "/v1/events" }: { key?: string; project?: string; path?: string } = {},
) => {
  const res = await fetch(url + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-project": project,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text.startsWith("{") ? JSON.parse(text) : text };
};

const count = async (table: "events" | "deliveries") =>
  (await testPool.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n;

test("concurrent requests with one key create one event and one delivery", async () => {
  const event = { type: "order.created", payload: { id: 1 } };
  for (let round = 1; round <= 5; round++) {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => post(event, { key: `key-${round}` })),
    );
    assert.deepEqual([...new Set(results.map((r) => r.status))], [202]);
    assert.equal(new Set(results.map((r) => r.body.eventId)).size, 1);
    assert.equal(results.filter((r) => !r.body.deduplicated).length, 1);
    assert.equal(await count("events"), round);
    assert.equal(await count("deliveries"), round);
  }
});

test("a reused key returns 409 for a different payload or type", async () => {
  const first = await post({ type: "order.created", payload: { a: 1, b: 2 } }, { key: "k" });
  const sameReordered = await post(
    '{ "payload": { "b": 2, "a": 1 }, "type": "order.created" }',
    { key: "k" },
  );
  assert.equal(sameReordered.status, 202);
  assert.equal(sameReordered.body.eventId, first.body.eventId);

  for (const event of [
    { type: "order.created", payload: { a: 1, b: 3 } },
    { type: "order.updated", payload: { a: 1, b: 2 } },
  ]) {
    const conflict = await post(event, { key: "k" });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.eventId, first.body.eventId);
  }
  assert.equal(await count("events"), 1);
  assert.equal(await count("deliveries"), 1);
});

test("keys are separate per project, and events without a key are never merged", async () => {
  const event = { type: "order.created", payload: {} };
  await post(event, { key: "k", project: "p1" });
  await post(event, { key: "k", project: "p2" });
  await post(event);
  await post(event);
  assert.equal(await count("events"), 4);
});

test("payloads are stored exactly as sent", async () => {
  const stored = async (id: string) =>
    (await testPool.query("SELECT payload::text AS text FROM events WHERE id = $1", [id])).rows[0].text;
  const payload = '{ "z": 12345678901234567890, "price": 10.00, "2": "é\\u00e9", "1": [1e2] }';
  const { body } = await post(`{"payload":${payload},"type":"order.created"}`, { key: "exact" });
  assert.equal(await stored(body.eventId), payload);

  // One digit past what JavaScript numbers can tell apart.
  const changed = payload.replace("567890", "567891");
  const conflict = await post(`{"payload":${changed},"type":"order.created"}`, { key: "exact" });
  assert.equal(conflict.status, 409);

  const broken = await post('{"type":"t","payload":{"a":"\\u0000"}}');
  assert.deepEqual([broken.status, broken.body.field], [400, "payload"]);
});

test("payloads are accepted up to exactly 256 KB", async () => {
  const limit = 256 * 1024;
  const wrapper = JSON.stringify({ d: "" }).length;
  const event = (bytes: number) => ({ type: "big", payload: { d: "x".repeat(bytes - wrapper) } });
  assert.equal((await post(event(limit))).status, 202);
  const over = await post(event(limit + 1));
  assert.equal(over.status, 413);
  assert.match(over.body.message, /256 KB/);
});

test("formatting and escaping do not count towards the payload limit", async () => {
  // About 600 KB on the wire, but 200 KB once parsed.
  const escaped = `{"type":"big","payload":{"d":"${"\\u00e9".repeat(100 * 1024)}"}}`;
  assert.equal((await post(escaped)).status, 202);
});

test("other routes keep the smaller default limit", async () => {
  const body = { d: "x".repeat(200 * 1024) };
  assert.equal((await post(body, { path: "/other" })).status, 413);
});

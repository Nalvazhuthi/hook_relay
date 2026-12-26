import { dropTestDb } from "./testDb.ts";
import test, { after, before, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import pg from "pg";
import appPool from "../config/db.ts";
import { errorHandler } from "../middleware/errors.ts";
import { replayDelivery } from "../controller/deliveryController.ts";
import { getEventById } from "../controller/eventController.ts";
import {
  getProjectOverview,
  listProjectEvents,
  replayProjectDelivery,
} from "../controller/projectController.ts";

// Uses a schema without foreign keys, so tests can insert only the rows they need.
const schema = `status_test_${process.pid}_${Date.now()}`;
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const testPool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: `-c search_path=${schema}`,
});
mock.method(appPool, "query", (sql: string, values?: unknown[]) => testPool.query(sql, values));

let server: Server;
let url: string;

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["projects", "events", "endpoints", "deliveries", "delivery_attempts"]) {
    await admin.query(
      `CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING INDEXES)`,
    );
  }
  await testPool.query(
    `INSERT INTO projects (id, name, slug, user_id, updated_at)
     VALUES ('p', 'P', 'p', 1, NOW()), ('other', 'O', 'o', 2, NOW())`,
  );
  await testPool.query(
    `INSERT INTO endpoints (id, project_id, url, encrypted_secret, status, updated_at)
     VALUES ('on', 'p', 'https://a.example', 's', 'active', NOW()),
            ('off', 'p', 'https://b.example', 's', 'disabled', NOW())`,
  );

  const app = express();
  app.use((req, _res, next) => {
    req.projectId = req.get("x-project") ?? "p";
    req.user = { id: 1 } as NonNullable<typeof req.user>;
    next();
  });
  app.get("/v1/events/:id", getEventById);
  app.post("/v1/deliveries/:id/replay", replayDelivery);
  app.get("/projects/:id/events", listProjectEvents);
  app.get("/projects/:id/overview", getProjectOverview);
  app.post("/projects/:id/dlq/:deliveryId/replay", replayProjectDelivery);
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

/** Each delivery is [endpoint, status, lease offset in seconds]. */
async function addEvent(id: string, deliveries: Array<[string, string, number?]>) {
  await testPool.query(
    "INSERT INTO events (id, project_id, type, payload) VALUES ($1, 'p', 't', '{}')",
    [id],
  );
  for (const [i, [endpoint, status, lease]] of deliveries.entries()) {
    await testPool.query(
      `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, lease_until, updated_at)
       VALUES ($1, $2, $3, $4, 1, NOW() + make_interval(secs => $5), NOW() + make_interval(secs => $6))`,
      [`${id}-${i}`, id, endpoint, status, lease ?? null, i],
    );
  }
}

const call = async (path: string, method = "GET", project = "p") => {
  const res = await fetch(url + path, { method, headers: { "x-project": project } });
  return { status: res.status, body: await res.json() };
};

const rawStatus = async (id: string) =>
  (await testPool.query("SELECT status::text FROM deliveries WHERE id = $1", [id])).rows[0].status;

test("event status covers no subscribers, paused, and the worst delivery", async () => {
  const cases: Array<[string, Array<[string, string, number?]>, string]> = [
    ["none", [], "no_subscribers"],
    ["paused", [["off", "pending"]], "paused"],
    ["retrying", [["on", "pending"]], "retrying"],
    ["retrying-hidden", [["on", "pending"], ["on", "succeeded"]], "retrying"],
    ["waiting", [["on", "pending"]], "pending"],
    ["done-then-disabled", [["off", "succeeded"]], "succeeded"],
    ["dead-and-disabled", [["off", "dead"]], "dead"],
    ["finishing", [["off", "processing", 30]], "processing"],
    ["crashed", [["off", "processing", -30]], "paused"],
    ["hidden-failure", [["on", "dead"], ["on", "succeeded"]], "dead"],
    ["partly-paused", [["off", "pending"], ["on", "succeeded"]], "paused"],
  ];
  for (const [id, deliveries] of cases) await addEvent(id, deliveries);
  await testPool.query("UPDATE deliveries SET attempt_count = 0 WHERE event_id = 'waiting'");

  const list = (await call("/projects/p/events")).body.events;
  for (const [id, , expected] of cases) {
    assert.equal(list.find((e: { id: string }) => e.id === id).status, expected, id);
    assert.equal((await call(`/v1/events/${id}`)).body.event.status, expected, id);
  }

  const filtered = async (status: string) =>
    (await call(`/projects/p/events?status=${status}`)).body.events.map((e: { id: string }) => e.id).sort();
  assert.deepEqual(await filtered("paused"), ["crashed", "partly-paused", "paused"]);
  assert.deepEqual(await filtered("no_subscribers"), ["none"]);
  assert.deepEqual(await filtered("pending"), ["waiting"]);
  assert.deepEqual(await filtered("retrying"), ["retrying", "retrying-hidden"]);
});

test("overview counts paused deliveries separately from retrying ones", async () => {
  await addEvent("a", [["off", "pending"], ["on", "pending"], ["on", "succeeded"]]);
  const { stats } = (await call("/projects/p/overview")).body;
  assert.equal(stats.paused, 1);
  assert.equal(stats.retrying, 1);
  assert.equal(stats.delivered, 1);
  assert.equal(stats.successRate, 50);
});

test("replay is refused for a disabled endpoint and changes nothing", async () => {
  await addEvent("a", [["off", "dead"], ["on", "dead"]]);
  for (const path of ["/v1/deliveries/a-0/replay", "/projects/p/dlq/a-0/replay"]) {
    const res = await call(path, "POST");
    assert.equal(res.status, 409);
    assert.match(res.body.message, /endpoint is disabled/);
  }
  assert.equal(await rawStatus("a-0"), "dead");

  assert.equal((await call("/projects/p/dlq/a-1/replay", "POST")).status, 200);
  assert.equal(await rawStatus("a-1"), "pending");
});

test("replay still hides deliveries from other projects and users", async () => {
  await addEvent("a", [["off", "dead"], ["on", "dead"]]);
  for (const id of ["a-0", "a-1", "missing"]) {
    assert.equal((await call(`/v1/deliveries/${id}/replay`, "POST", "other")).status, 404);
    assert.equal((await call(`/projects/other/dlq/${id}/replay`, "POST")).status, 404);
  }
  assert.equal(await rawStatus("a-1"), "dead");
});

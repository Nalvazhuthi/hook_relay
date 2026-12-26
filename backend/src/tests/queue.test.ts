import { dropTestDb } from "./testDb.ts";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { claimNextDelivery, startDispatcher } from "../queue.ts";

// Uses a schema without foreign keys, so tests can insert only the rows they need.
const schema = `queue_test_${process.pid}_${Date.now()}`;
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: `-c search_path=${schema}`,
  max: 10,
});

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["users", "projects", "events", "endpoints", "deliveries"]) {
    await admin.query(
      `CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING INDEXES)`,
    );
  }
});

after(async () => {
  await pool.end();
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
  await dropTestDb();
});

beforeEach(async () => {
  await pool.query("TRUNCATE events, endpoints, deliveries");
  await pool.query(
    "INSERT INTO events (id, project_id, type, payload) VALUES ('evt', 'p', 't', '{}')",
  );
});

const addEndpoint = (id: string, limit: number | null = null) =>
  pool.query(
    `INSERT INTO endpoints (id, project_id, url, encrypted_secret, concurrency_limit, updated_at)
     VALUES ($1, 'p', 'https://example.com', 's', $2, NOW())`,
    [id, limit],
  );

/** Adds due deliveries. Smaller `age` means newer, so it is claimed later. */
const addDeliveries = (endpoint: string, count: number, age = 10) =>
  pool.query(
    `INSERT INTO deliveries (id, event_id, endpoint_id, next_attempt_at, updated_at)
     SELECT $1 || '-' || n, 'evt', $1, NOW() - make_interval(secs => $3), NOW()
     FROM generate_series(1, $2::int) n`,
    [endpoint, count, age],
  );

const claimMany = async (count: number, limit: number) =>
  (
    await Promise.all(
      Array.from({ length: count }, () => claimNextDelivery(pool, limit)),
    )
  ).filter((job) => job !== null);

test("concurrent claims never exceed the cap or claim a job twice", async () => {
  await addEndpoint("a");
  await addDeliveries("a", 30);
  const jobs = await claimMany(30, 5);
  assert.equal(jobs.length, 5);
  assert.equal(new Set(jobs.map((j) => j.id)).size, 5);
});

test("a full endpoint does not hide newer work for other endpoints", async () => {
  await addEndpoint("dead");
  await addEndpoint("healthy");
  await addDeliveries("dead", 50, 100);
  await addDeliveries("healthy", 1, 1);
  const jobs = await claimMany(10, 5);
  assert.equal(jobs.filter((j) => j.endpoint_id === "dead").length, 5);
  assert.equal(jobs.filter((j) => j.endpoint_id === "healthy").length, 1);
});

test("an endpoint's own limit overrides the default", async () => {
  await addEndpoint("one", 1);
  await addEndpoint("eight", 8);
  await addDeliveries("one", 10);
  await addDeliveries("eight", 10);
  const jobs = await claimMany(20, 5);
  assert.equal(jobs.filter((j) => j.endpoint_id === "one").length, 1);
  assert.equal(jobs.filter((j) => j.endpoint_id === "eight").length, 8);
});

test("a finished delivery frees its slot", async () => {
  await addEndpoint("a");
  await addDeliveries("a", 3);
  const first = await claimNextDelivery(pool, 1);
  assert.equal(await claimNextDelivery(pool, 1), null);
  await pool.query(
    "UPDATE deliveries SET status = 'succeeded', lease_until = NULL WHERE id = $1",
    [first!.id],
  );
  assert.ok(await claimNextDelivery(pool, 1));
});

test("deliveries from a crashed worker are reclaimed even when they filled the cap", async () => {
  await addEndpoint("a");
  await addDeliveries("a", 5);
  assert.equal((await claimMany(5, 5)).length, 5);
  await pool.query("UPDATE deliveries SET lease_until = NOW() - INTERVAL '1 second'");
  assert.equal((await claimMany(10, 5)).length, 5);
});

test("disabled endpoints and future retries are not claimed", async () => {
  await addEndpoint("off");
  await addEndpoint("later");
  await addDeliveries("off", 1);
  await addDeliveries("later", 1, -60);
  await pool.query("UPDATE endpoints SET status = 'disabled' WHERE id = 'off'");
  assert.equal(await claimNextDelivery(pool, 5), null);
});

const dispatch = (
  jobs: number[],
  concurrency: number,
  process: (job: number) => Promise<void>,
  onError: (err: unknown) => void = assert.ifError,
  pollIntervalMs = 5,
) =>
  startDispatcher<number>({
    concurrency,
    pollIntervalMs,
    claim: async () => jobs.shift() ?? null,
    process,
    onError,
  });

test("dispatcher runs jobs in parallel up to its limit", async () => {
  let running = 0;
  let peak = 0;
  let completed = 0;
  const dispatcher = dispatch([...Array(20).keys()], 4, async () => {
    peak = Math.max(peak, ++running);
    await sleep(10);
    running--;
    completed++;
  });
  while (completed < 20) await sleep(5);
  await dispatcher.stop();
  assert.equal(peak, 4);
});

test("dispatcher claims again as soon as a job finishes, without waiting to poll", async () => {
  const claims: number[] = [];
  let jobs = 3;
  let busy = false;
  const started = Date.now();
  const dispatcher = startDispatcher<number>({
    concurrency: 10,
    pollIntervalMs: 60_000,
    // Like an endpoint at its cap: nothing is claimable while a job runs.
    claim: async () => (busy || jobs === 0 ? null : ((busy = true), jobs--)),
    process: async (job) => {
      await sleep(10);
      claims.push(job);
      busy = false;
    },
    onError: assert.ifError,
  });
  while (claims.length < 3 && Date.now() - started < 3000) await sleep(5);
  await dispatcher.stop();
  assert.equal(claims.length, 3);
});

test("dispatcher keeps going after a job or a claim fails", async () => {
  const errors: string[] = [];
  const done: number[] = [];
  let calls = 0;
  const jobs = [1, 2, 3];
  const dispatcher = startDispatcher<number>({
    concurrency: 1,
    pollIntervalMs: 5,
    claim: async () => {
      if (calls++ === 0) throw new Error("claim");
      return jobs.shift() ?? null;
    },
    process: async (job) => {
      if (job === 1) throw new Error("job");
      done.push(job);
    },
    onError: (err) => errors.push((err as Error).message),
  });
  while (done.length < 2) await sleep(5);
  await dispatcher.stop();
  assert.deepEqual(errors, ["claim", "job"]);
  assert.deepEqual(done, [2, 3]);
});

test("stop waits for running jobs and claims nothing more", async () => {
  const jobs = [1, 2, 3, 4];
  let finished = 0;
  const dispatcher = dispatch(jobs, 2, async () => {
    await sleep(40);
    finished++;
  });
  await sleep(10);
  await dispatcher.stop();
  assert.equal(finished, 2);
  assert.deepEqual(jobs, [3, 4]);
});

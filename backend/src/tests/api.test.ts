import { dropTestDb } from "./testDb.ts";
import test, { after, before, mock } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import app from "../app.ts";
import pool from "../config/db.ts";
import { takeToken } from "../middleware/rateLimit.ts";
import { claimNextDelivery } from "../queue.ts";

// The complete API, with nothing replaced, against a database built by the migrations.
let server: Server;
let base: string;
let log = "";

before(async () => {
  // Without SMTP_URL, emails are printed, which is where the tests read their links.
  mock.method(console, "log", (text: string) => void (log += `${text}\n`));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.PUBLIC_API_URL = base;
});

after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
  await dropTestDb();
});

const call = async (method: string, path: string, token?: string, body?: unknown, headers = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
};

const until = async <T>(check: () => T | Promise<T>, what: string): Promise<NonNullable<T>> => {
  for (let i = 0; i < 200; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
};
const emailedToken = (page: string, email: string) =>
  until(() => {
    const emails = log.split("--- Email").filter((text) => text.includes(`To: ${email}`));
    return emails.at(-1)?.match(new RegExp(`/${page}#token=([\\w-]+)`))?.[1];
  }, `an email with a ${page} link`);

let users = 0;
async function newUser(password = "correct-horse") {
  // Registration is limited per address, so clear the limits between tests.
  await pool.query("DELETE FROM rate_limits");
  const email = `user${++users}@example.com`;
  const registered = await call("POST", "/api/auth/register", undefined, { name: "U", email, password });
  assert.equal(registered.status, 201);
  const login = await call("POST", "/api/auth/login", undefined, { email, password });
  return { email, password, jwt: login.body.token as string };
}
async function newProject() {
  const user = await newUser();
  const { body } = await call("POST", "/api/projects", user.jwt, { name: "Shop" });
  const project = `/api/projects/${body.project.id}`;
  const key = (await call("POST", `${project}/keys`, user.jwt, {})).body.apiKey as string;
  return { ...user, id: body.project.id as string, project, key };
}

test("passwords can be reset once, which ends every session", async () => {
  const { email, jwt } = await newUser();
  const unknown = await call("POST", "/api/auth/forgot-password", undefined, { email: "nobody@example.com" });
  const known = await call("POST", "/api/auth/forgot-password", undefined, { email });
  assert.equal(known.status, 202);
  assert.equal(known.body.message, unknown.body.message);

  const token = await emailedToken("reset-password", email);
  assert.ok(!JSON.stringify((await pool.query("SELECT * FROM user_tokens")).rows).includes(token));
  const reset = (password: string) =>
    call("POST", "/api/auth/reset-password", undefined, { token, password });
  assert.equal((await reset("short")).body.field, "password");
  assert.equal((await reset("brand-new-password")).status, 200);
  assert.equal((await reset("another-password")).body.code, "invalid_token");

  assert.equal((await call("GET", "/api/auth/getme", jwt)).status, 401);
  const login = (password: string) => call("POST", "/api/auth/login", undefined, { email, password });
  assert.equal((await login("correct-horse")).status, 401);
  const session = (await login("brand-new-password")).body.token;
  assert.equal((await call("GET", "/api/auth/getme", session)).status, 200);
});

test("expired reset links and links for another purpose are refused", async () => {
  const { email } = await newUser();
  const verify = await emailedToken("verify-email", email);
  const wrongPurpose = { token: verify, password: "brand-new-password" };
  assert.equal((await call("POST", "/api/auth/reset-password", undefined, wrongPurpose)).status, 400);

  await call("POST", "/api/auth/forgot-password", undefined, { email });
  const token = await emailedToken("reset-password", email);
  await pool.query("UPDATE user_tokens SET expires_at = NOW() - INTERVAL '1 second'");
  const expired = { token, password: "brand-new-password" };
  assert.equal((await call("POST", "/api/auth/reset-password", undefined, expired)).status, 400);
});

test("email addresses can be verified, and private columns stay private", async () => {
  const { email, jwt } = await newUser();
  const me = async () => (await call("GET", "/api/auth/getme", jwt)).body.user;
  assert.equal((await me()).email_verified_at, null);
  const token = await emailedToken("verify-email", email);
  assert.equal((await call("POST", "/api/auth/verify-email", undefined, { token })).status, 200);
  assert.ok((await me()).email_verified_at);
  assert.ok(!("password" in (await me())) && !("token_version" in (await me())));
});

test("registration signs in, and the profile can be changed", async () => {
  await pool.query("DELETE FROM rate_limits");
  const email = "profile@example.com";
  const password = "correct-horse";
  const { token } = (await call("POST", "/api/auth/register", undefined, { name: "Old", email, password })).body;
  const me = async (jwt: string) => call("GET", "/api/auth/getme", jwt);
  assert.equal((await me(token)).status, 200);
  assert.equal((await call("PATCH", "/api/auth/me", token, { name: " " })).body.field, "name");
  assert.equal((await call("PATCH", "/api/auth/me", token, { name: "New" })).body.user.name, "New");

  const changeEmail = (body: object) => call("POST", "/api/auth/change-email", token, body);
  const { email: taken } = await newUser();
  const oldLink = await emailedToken("verify-email", email);
  assert.equal((await changeEmail({ email: "x@example.com", password: "wrong" })).body.field, "password");
  assert.equal((await changeEmail({ email: taken, password })).status, 409);
  assert.equal((await changeEmail({ email: "moved@example.com", password })).status, 200);
  assert.equal((await call("POST", "/api/auth/verify-email", undefined, { token: oldLink })).status, 400);
  const newLink = await emailedToken("verify-email", "moved@example.com");
  assert.equal((await call("POST", "/api/auth/verify-email", undefined, { token: newLink })).status, 200);
  await until(() => log.includes("now uses moved@example.com"), "a notice to the old address");

  const change = (body: object) => call("POST", "/api/auth/change-password", token, body);
  assert.equal((await change({ currentPassword: "wrong", newPassword: "brand-new-password" })).body.field, "currentPassword");
  assert.equal((await change({ currentPassword: password, newPassword: "short" })).body.field, "newPassword");
  const changed = await change({ currentPassword: password, newPassword: "brand-new-password" });
  assert.equal((await me(token)).status, 401, "other sessions end");
  assert.equal((await me(changed.body.token)).body.user.email, "moved@example.com");

  assert.equal((await call("DELETE", "/api/auth/me", changed.body.token, { password })).status, 400);
  assert.equal((await call("DELETE", "/api/auth/me", changed.body.token, { password: "brand-new-password" })).status, 200);
  assert.equal((await me(changed.body.token)).status, 401);
});

test("admins can suspend users and change roles", async () => {
  const admin = await newUser();
  const user = await newProject();
  await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [admin.email]);
  const idOf = async (email: string) => (await pool.query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id;
  const path = `/api/admin/users/${await idOf(user.email)}`;
  await call("POST", "/v1/endpoints", user.key, { url: "https://a.example", subscriptions: ["t"] });
  const { eventId } = (await call("POST", "/v1/events", user.key, { type: "t", payload: {} })).body;
  const due = async () =>
    (await pool.query("SELECT next_attempt_at <= NOW() AS due FROM deliveries WHERE event_id = $1", [eventId])).rows[0].due;

  assert.equal((await call("PATCH", path, user.jwt, { role: "admin" })).status, 403);
  assert.equal((await call("PATCH", `/api/admin/users/${await idOf(admin.email)}`, admin.jwt, { role: "user" })).status, 400);
  assert.equal((await call("PATCH", path, admin.jwt, { suspended: "yes" })).body.field, "suspended");
  assert.equal((await call("PATCH", "/api/admin/users/999999", admin.jwt, { suspended: true })).status, 404);

  assert.ok((await call("PATCH", path, admin.jwt, { suspended: true })).body.user.suspended_at);
  assert.equal(await due(), false);
  // Even work that is due must not be sent, such as a retry scheduled a moment too late.
  await pool.query("UPDATE deliveries SET next_attempt_at = NOW() - INTERVAL '1 year' WHERE event_id = $1", [eventId]);
  const claimed = await claimNextDelivery(pool, 5);
  assert.notEqual(claimed?.event_id, eventId);
  await pool.query("UPDATE deliveries SET next_attempt_at = 'infinity' WHERE event_id = $1", [eventId]);
  assert.equal((await call("GET", "/api/auth/getme", user.jwt)).body.code, "account_suspended");
  assert.equal((await call("POST", "/v1/events", user.key, { type: "t", payload: {} })).body.code, "account_suspended");
  const login = () => call("POST", "/api/auth/login", undefined, { email: user.email, password: user.password });
  assert.equal((await login()).body.code, "account_suspended");

  assert.equal((await call("PATCH", path, admin.jwt, { suspended: false, role: "admin" })).body.user.role, "admin");
  assert.equal(await due(), true);
  assert.equal((await login()).status, 200);
  const list = (await call("GET", "/api/admin/users", user.jwt)).body;
  assert.ok(list.health.events >= 1 && list.health.due >= 1);
});

test("a payload can be an object or a list, but not plain text", async () => {
  const { key } = await newProject();
  const send = (payload: unknown) => call("POST", "/v1/events", key, { type: "t", payload });
  const list = await send([1, { a: 2 }]);
  assert.equal(list.status, 202);
  assert.deepEqual((await call("GET", `/v1/events/${list.body.eventId}`, key)).body.event.payload, [1, { a: 2 }]);
  assert.match((await send("text")).body.message, /object or list/);
});

test("misspelled fields are refused with a suggestion", async () => {
  const { key, jwt, project } = await newProject();
  const send = (body: object) => call("POST", "/v1/events", key, { type: "t", payload: {}, ...body });
  const wrong = await send({ customer_id: "cus_1" });
  assert.deepEqual([wrong.status, wrong.body.field], [400, "customer_id"]);
  assert.match(wrong.body.message, /Did you mean "customerId"/);
  assert.match((await send({ extra: 1 })).body.message, /Allowed fields: type, payload/);
  assert.equal((await call("GET", "/v1/events", key)).body.events.length, 0);
  assert.equal((await call("POST", "/v1/endpoints", key, { url: "https://a.example", customer_id: "c" })).status, 400);
  assert.equal((await call("POST", `${project}/test-event`, jwt, { endpoint_id: "x" })).status, 400);
});

test("deleting an endpoint keeps the history of past events", async () => {
  const { key, jwt, project } = await newProject();
  const { endpoint } = (await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["t"] })).body;
  const send = async () => (await call("POST", "/v1/events", key, { type: "t", payload: {} })).body;
  const [done, dead, waiting] = [await send(), await send(), await send()];
  const setStatus = (id: string, status: string) =>
    pool.query('UPDATE deliveries SET status = $2::"DeliveryStatus" WHERE event_id = $1', [id, status]);
  await setStatus(done.eventId, "succeeded");
  await setStatus(dead.eventId, "dead");
  assert.equal((await call("DELETE", `/v1/endpoints/${endpoint.id}`, key)).status, 200);
  assert.equal((await call("DELETE", `/v1/endpoints/${endpoint.id}`, key)).status, 404);
  assert.equal((await call("GET", "/v1/endpoints", key)).body.endpoints.length, 0);

  const detail = async (id: string) => (await call("GET", `/v1/events/${id}`, key)).body;
  assert.equal((await detail(done.eventId)).event.status, "succeeded");
  assert.equal((await detail(dead.eventId)).event.status, "dead");
  const canceled = await detail(waiting.eventId);
  assert.equal(canceled.event.status, "canceled");
  assert.equal(canceled.deliveries[0].endpoint_status, "deleted");
  assert.equal((await call("POST", `/v1/deliveries/${canceled.deliveries[0].id}/replay`, key)).body.code, "endpoint_deleted");
  assert.equal((await call("GET", "/v1/deliveries?status=dead", key)).body.deliveries.length, 0);
  assert.equal((await send()).deliveriesCreated, 0);

  const { stats, endpointHealth } = (await call("GET", `${project}/overview`, jwt)).body;
  assert.deepEqual([stats.noSubscribers, stats.delivered, stats.inDlq, endpointHealth.length], [1, 1, 0, 0]);
  const { rows } = await pool.query("SELECT encrypted_secret FROM endpoints WHERE id = $1", [endpoint.id]);
  assert.equal(rows[0].encrypted_secret, "");
});

test("registration validates its input", async () => {
  const valid = { name: "U", email: "new@example.com", password: "long-enough" };
  for (const [field, value] of [["password", "1234567"], ["password", "x".repeat(73)], ["email", "nope"], ["name", " "]]) {
    const res = await call("POST", "/api/auth/register", undefined, { ...valid, [field]: value });
    assert.deepEqual([res.status, res.body.field], [400, field]);
  }
});

test("repeated sign-in attempts are limited", async () => {
  const { email } = await newUser();
  await pool.query("DELETE FROM rate_limits");
  const statuses = [];
  let last;
  for (let i = 0; i < 11; i++) {
    last = await call("POST", "/api/auth/login", undefined, { email, password: "wrong" });
    statuses.push(last.status);
  }
  assert.deepEqual(statuses, [...Array(10).fill(401), 429]);
  assert.equal(last!.body.code, "rate_limited");
  assert.ok(Number(last!.headers.get("retry-after")) > 0);
});

test("the shared rate limit is exact under concurrency and refills", async () => {
  const limit = { burst: 20, perSecond: 0.001 };
  const waits = await Promise.all(Array.from({ length: 50 }, () => takeToken("burst", limit)));
  assert.equal(waits.filter((wait) => wait === 0).length, 20);
  await pool.query("UPDATE rate_limits SET updated_at = NOW() - INTERVAL '3001 seconds' WHERE key = 'burst'");
  const later = await Promise.all(Array.from({ length: 10 }, () => takeToken("burst", limit)));
  assert.equal(later.filter((wait) => wait === 0).length, 3);
});

test("errors carry a code, a field and a request ID, and hide internals", async () => {
  const { jwt, project, key } = await newProject();
  const bad = await call("POST", "/v1/events", key, { payload: {} });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, "invalid_request");
  assert.equal(bad.body.field, "type");
  assert.equal(bad.body.requestId, bad.headers.get("x-request-id"));
  assert.equal((await call("GET", "/nope")).body.code, "not_found");
  assert.equal((await call("GET", "/v1/events")).body.code, "unauthorized");

  const malformed = await fetch(`${base}/v1/events`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  assert.equal(((await malformed.json()) as { code: string }).code, "invalid_json");

  const errors = mock.method(console, "error", () => {});
  const query = mock.method(pool, "query", async () => {
    throw new Error("password authentication failed for user secret_user");
  });
  const failed = await call("POST", `${project}/endpoints`, jwt, { url: "https://a.example" });
  query.mock.restore();
  errors.mock.restore();
  assert.equal(failed.status, 500);
  assert.equal(failed.body.code, "internal_error");
  assert.ok(!JSON.stringify(failed.body).includes("secret_user"));
});

test("workspaces need only a name, and taken slugs return 409", async () => {
  const { jwt } = await newUser();
  const create = (body: object) => call("POST", "/api/projects", jwt, body);
  const [a, b] = [await create({ name: "Acme Ltd" }), await create({ name: "Acme Ltd" })];
  assert.match(a.body.project.slug, /^acme-ltd-[0-9a-f]{6}$/);
  assert.notEqual(a.body.project.slug, b.body.project.slug);
  assert.equal((await create({ name: "X", slug: "taken" })).status, 201);
  assert.equal((await create({ name: "X", slug: "taken" })).body.code, "slug_taken");
  assert.equal((await create({ name: "" })).body.field, "name");
});

test("endpoints can be created, edited and deleted with an API key", async () => {
  const { key } = await newProject();
  for (const url of ["http://a.example", "https://", "https://169.254.169.254/", "https://localhost/x", "https://[::1]/", "https://u:p@a.example", "https://intranet"]) {
    const res = await call("POST", "/v1/endpoints", key, { url });
    assert.deepEqual([res.status, res.body.field], [400, "url"], url);
  }
  const wildcard = await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["*"] });
  assert.equal(wildcard.body.field, "subscriptions");
  for (const subscriptions of [undefined, []]) {
    const none = await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions });
    assert.deepEqual([none.status, none.body.field], [400, "subscriptions"]);
  }

  const created = await call("POST", "/v1/endpoints", key, { url: "https://a.example/hook", subscriptions: ["b", "a", "a"], customerId: "cus_1" });
  assert.equal(created.status, 201);
  assert.match(created.body.signingSecret, /^whsec_[A-Za-z0-9+/]{32}$/);
  const { id } = created.body.endpoint;
  const path = `/v1/endpoints/${id}`;

  const edited = await call("PATCH", path, key, { url: "https://b.example", subscriptions: ["c"] });
  assert.equal(edited.body.endpoint.url, "https://b.example");
  assert.deepEqual(edited.body.endpoint.subscriptions, ["c"]);
  assert.equal((await call("PATCH", path, key, { subscriptions: [] })).status, 400);
  assert.equal(edited.body.endpoint.customer_id, "cus_1", "fields left out stay as they are");
  assert.equal((await call("PATCH", path, key, { customerId: null })).body.endpoint.customer_id, null);

  const stranger = await newProject();
  for (const [method, suffix] of [["GET", ""], ["PATCH", ""], ["DELETE", ""], ["POST", "/replay"], ["POST", "/rotate-secret"]]) {
    const body = method === "GET" ? undefined : suffix === "/replay" ? { since: "2020-01-01" } : {};
    assert.equal((await call(method, path + suffix, stranger.key, body)).status, 404, method + suffix);
  }
  assert.equal((await call("DELETE", `${stranger.project}/endpoints/${id}`, stranger.jwt)).status, 404);
  assert.equal((await call("DELETE", path, key)).status, 200);
  assert.equal((await call("GET", path, key)).status, 404);
});

test("events are listed page by page without gaps or repeats", async () => {
  const { id, key, project, jwt } = await newProject();
  // Identical timestamps, so only the ID separates them.
  await pool.query(
    `INSERT INTO events (id, project_id, type, payload, created_at)
     SELECT 'page_' || n, $1, CASE WHEN n % 2 = 0 THEN 'even' ELSE 'odd' END, '{}', '2026-01-01'
     FROM generate_series(1, 25) n`,
    [id],
  );
  for (const [path, token] of [["/v1/events", key], [`${project}/events`, jwt]]) {
    const seen: string[] = [];
    let cursor = "";
    do {
      const { body } = await call("GET", `${path}?limit=10&cursor=${cursor}`, token);
      seen.push(...body.events.map((event: { id: string }) => event.id));
      cursor = body.nextCursor ?? "";
    } while (cursor);
    assert.equal(seen.length, 25);
    assert.equal(new Set(seen).size, 25);
  }
  assert.equal((await call("GET", "/v1/events?type=odd", key)).body.events.length, 13);
  assert.equal((await call("GET", "/v1/events?q=%25", key)).body.events.length, 0);
  for (const [query, field] of [["limit=0", "limit"], ["limit=101", "limit"], ["cursor=abc", "cursor"], ["status=nope", "status"]]) {
    assert.equal((await call("GET", `/v1/events?${query}`, key)).body.field, field);
  }
});

test("events reach only the endpoints of the customer they name", async () => {
  const { key } = await newProject();
  const endpoint = async (customerId?: string) =>
    (await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["t"], customerId })).body.endpoint.id;
  const [own, first, second] = [await endpoint(), await endpoint("cus_1"), await endpoint("cus_2")];
  const targets = async (customerId?: string) => {
    const { body } = await call("POST", "/v1/events", key, { type: "t", payload: {}, customerId });
    const { rows } = await pool.query("SELECT endpoint_id FROM deliveries WHERE event_id = $1", [body.eventId]);
    return rows.map((row) => row.endpoint_id);
  };
  assert.deepEqual(await targets(), [own]);
  assert.deepEqual(await targets("cus_1"), [first]);
  assert.deepEqual(await targets("cus_2"), [second]);
  assert.deepEqual(await targets("cus_3"), []);

  const listed = (await call("GET", "/v1/endpoints?customerId=cus_1", key)).body.endpoints;
  assert.deepEqual(listed.map((item: { id: string }) => item.id), [first]);
  assert.equal((await call("GET", "/v1/events?customerId=cus_1", key)).body.events.length, 1);

  const send = (customerId: string) =>
    call("POST", "/v1/events", key, { type: "t", payload: {}, customerId }, { "idempotency-key": "k" });
  assert.equal((await send("cus_1")).status, 202);
  assert.equal((await send("cus_2")).body.code, "idempotency_conflict");
});

test("events for a disabled endpoint wait until it is enabled", async () => {
  await pool.query("DELETE FROM projects"); // so the claims below see only this test's work
  const { key } = await newProject();
  const { endpoint } = (await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["t"] })).body;
  const path = `/v1/endpoints/${endpoint.id}`;
  const send = async (idempotencyKey: string) =>
    (await call("POST", "/v1/events", key, { type: "t", payload: {} }, { "idempotency-key": idempotencyKey })).body;
  const status = async (id: string) => (await call("GET", `/v1/events/${id}`, key)).body.event.status;
  const due = async () =>
    (await pool.query("SELECT COUNT(*)::int AS n FROM deliveries WHERE endpoint_id = $1 AND next_attempt_at <= NOW()", [endpoint.id])).rows[0].n;

  await call("PATCH", path, key, { status: "disabled" });
  const held = await send("a");
  assert.equal(held.deliveriesCreated, 1);
  assert.equal(await status(held.eventId), "paused");
  assert.equal(await due(), 0);
  assert.equal(await claimNextDelivery(pool, 5), null);

  await call("PATCH", path, key, { status: "active" });
  assert.equal(await due(), 1);
  assert.equal((await claimNextDelivery(pool, 5))?.event_id, held.eventId);

  // Events that arrive while the endpoint is being switched are never left behind.
  for (let round = 0; round < 10; round++) {
    await call("PATCH", path, key, { status: "disabled" });
    await Promise.all([
      ...Array.from({ length: 8 }, (_, i) => send(`${round}-${i}`)),
      call("PATCH", path, key, { status: "active" }),
    ]);
  }
  assert.equal(await due(), 81);
});

test("test events go only where they are wanted", async () => {
  const { key, jwt, project } = await newProject();
  const add = async (body: object) =>
    (await call("POST", "/v1/endpoints", key, { url: "https://a.example", ...body })).body.endpoint.id as string;
  const orders = await add({ subscriptions: ["order.created"] });
  const tests = await add({ subscriptions: ["test.event"] });
  await add({ subscriptions: ["test.event"], customerId: "cus_1" });
  const send = (body: object) => call("POST", `${project}/test-event`, jwt, body);
  const targets = async (body: object) => {
    const { eventId } = (await send(body)).body;
    const { rows } = await pool.query("SELECT endpoint_id FROM deliveries WHERE event_id = $1", [eventId]);
    return rows.map((row) => row.endpoint_id);
  };
  assert.deepEqual(await targets({}), [tests]);
  assert.deepEqual(await targets({ endpointId: orders }), [orders]);

  await call("PATCH", `/v1/endpoints/${orders}`, key, { status: "disabled" });
  assert.equal((await send({ endpointId: orders })).body.code, "endpoint_disabled");
  assert.equal((await send({ endpointId: "ep_missing" })).status, 404);
  assert.equal((await send({ endpointId: null })).status, 400);
});

test("a second rotation can't silently end a secret that is still in use", async () => {
  const { key, jwt, project } = await newProject();
  const { endpoint } = (await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["t"] })).body;
  const path = `/v1/endpoints/${endpoint.id}`;
  const secrets = async () =>
    (await pool.query("SELECT encrypted_secret, previous_encrypted_secret FROM endpoints WHERE id = $1", [endpoint.id])).rows[0];
  assert.equal(endpoint.previous_secret_expires_at, null);

  // A double click must rotate only once.
  const both = await Promise.all([1, 2].map(() => call("POST", `${path}/rotate-secret`, key)));
  assert.deepEqual(both.map((res) => res.status).sort(), [200, 409]);
  const rotated = await secrets();
  const { previous_secret_expires_at: expiry } = (await call("GET", path, key)).body.endpoint;
  assert.ok(Math.abs(new Date(expiry).getTime() - Date.now() - 24 * 3600e3) < 60_000);

  const again = await call("POST", `${project}/endpoints/${endpoint.id}/rotate-secret`, jwt, {});
  assert.equal(again.body.code, "rotation_in_progress");
  assert.deepEqual(await secrets(), rotated);
  assert.equal((await call("POST", `${path}/rotate-secret`, key, { replacePrevious: true })).status, 200);
  assert.equal((await secrets()).previous_encrypted_secret, rotated.encrypted_secret);
  assert.equal((await call("POST", "/v1/endpoints/missing/rotate-secret", key, {})).status, 404);
});

test("bulk replay covers one endpoint, one period and only failures", async () => {
  const { id, key, project, jwt } = await newProject();
  const endpoint = async () =>
    (await call("POST", "/v1/endpoints", key, { url: "https://a.example", subscriptions: ["t"] })).body.endpoint.id as string;
  const [ep, other] = [await endpoint(), await endpoint()];
  const add = async (name: string, endpointId: string, status: string, hoursAgo: number, attempts = 7) => {
    const row = `${id}_${name}`;
    await pool.query("INSERT INTO events (id, project_id, type, payload) VALUES ($1, $2, 't', '{}')", [row, id]);
    await pool.query(
      `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, created_at, updated_at)
       VALUES ($1, $1, $2, $3::"DeliveryStatus", $5, NOW() - make_interval(hours => $4), NOW())`,
      [row, endpointId, status, hoursAgo, attempts],
    );
  };
  await add("recent", ep, "dead", 1);
  await add("recent2", ep, "dead", 2);
  await add("old", ep, "dead", 48);
  await add("done", ep, "succeeded", 1);
  await add("elsewhere", other, "dead", 1);
  await add("retrying", ep, "pending", 1, 3);
  await add("untried", ep, "pending", 1, 0);

  assert.equal((await call("GET", "/v1/deliveries?status=dead&limit=3", key)).body.deliveries.length, 3);
  assert.equal((await call("GET", `/v1/deliveries?status=dead&endpointId=${other}`, key)).body.deliveries.length, 1);

  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600e3).toISOString();
  const path = `/v1/endpoints/${ep}`;
  assert.equal((await call("POST", `${path}/replay`, key, {})).body.field, "since");
  assert.equal((await call("POST", `${path}/replay`, key, { since: hoursAgo(1), until: hoursAgo(2) })).body.field, "until");
  await call("PATCH", path, key, { status: "disabled" });
  assert.equal((await call("POST", `${path}/replay`, key, { since: hoursAgo(5) })).body.code, "endpoint_disabled");
  await call("PATCH", path, key, { status: "active" });

  assert.equal((await call("POST", `${path}/replay`, key, { since: hoursAgo(72), until: hoursAgo(24) })).body.replayed, 1);
  assert.equal((await call("POST", `${project}/endpoints/${ep}/replay`, jwt, { since: hoursAgo(5) })).body.replayed, 3);
  const { rows } = await pool.query("SELECT status::text, COUNT(*)::int AS n FROM deliveries WHERE endpoint_id = $1 GROUP BY 1", [ep]);
  assert.deepEqual(Object.fromEntries(rows.map((row) => [row.status, row.n])), { pending: 5, succeeded: 1 });
});

test("the real worker delivers to a test inbox, including work left by a crash", async () => {
  await pool.query("DELETE FROM projects");
  const { jwt, key, project } = await newProject();
  const { inbox, signingSecret } = (await call("POST", `${project}/inboxes`, jwt, {})).body;
  assert.match(signingSecret ?? inbox.signingSecret ?? "whsec_", /^whsec_/);
  const send = async (n: number) =>
    (await call("POST", "/v1/events", key, { type: "test.event", payload: { n, text: "é\u2028" } })).body.eventId as string;

  // Looks like a worker died while sending this one.
  const crashed = await send(1);
  await pool.query(
    "UPDATE deliveries SET status = 'processing', lease_until = NOW() - INTERVAL '1 second' WHERE event_id = $1",
    [crashed],
  );
  const { rows } = await pool.query("SELECT endpoint_id FROM test_inboxes");
  await call("POST", `/v1/endpoints/${rows[0].endpoint_id}/rotate-secret`, key, {});
  await send(2);

  let output = "";
  const worker = spawn(process.execPath, [new URL("../worker.ts", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1")], {
    env: { ...process.env },
  });
  worker.stdout.on("data", (chunk) => (output += chunk));
  worker.stderr.on("data", (chunk) => (output += chunk));
  try {
    const requests = await until(async () => {
      const { body } = await call("GET", `${project}/inboxes/${inbox.id}/requests`, jwt);
      return body.requests.length === 2 && body.requests;
    }, `the worker to deliver. It printed:\n${output}`);
    assert.deepEqual(requests.map((r: { signature_valid: boolean }) => r.signature_valid), [true, true]);
    await until(
      async () => (await call("GET", `/v1/events/${crashed}`, key)).body.event.status === "succeeded",
      "the crashed delivery to succeed",
    );
  } finally {
    const exited = new Promise((resolve) => worker.once("exit", resolve));
    worker.kill();
    await exited;
  }

  // Deleting the workspace must not leave the captured requests behind.
  assert.equal((await call("DELETE", project, jwt)).status, 200);
  const left = await pool.query("SELECT (SELECT COUNT(*) FROM test_inboxes)::int + (SELECT COUNT(*) FROM test_inbox_requests)::int AS n");
  assert.equal(left.rows[0].n, 0);
});

import test, { after, before, mock } from "node:test";
import assert from "node:assert/strict";
import dgram from "node:dgram";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import pool from "../config/db.ts";
import { errorHandler } from "../middleware/errors.ts";
import adminRouter from "../router/adminRouter.ts";
import { registerUser } from "../controller/authController.ts";
import {
  createPinnedLookup,
  hostnameForConnect,
  isBlockedIp,
  resolveHost,
} from "../utils/ssrf.ts";

// The database is mocked throughout, so these tests never touch real data.
process.env.JWT_SECRET = "test-only-secret";
let role = "user";
let queries: string[] = [];
mock.method(pool, "query", async (sql: string) => {
  queries.push(sql);
  if (sql.includes("SELECT * FROM users WHERE id")) {
    return { rows: [{ id: 1, name: "T", email: "t@example.com", role, password: "hash" }] };
  }
  if (sql.includes("SELECT role")) return { rows: [{ role }] };
  if (sql.includes("SELECT * FROM users WHERE email")) return { rows: [] };
  if (sql.includes("INSERT INTO users")) return { rows: [{ id: 2, email: "n@example.com" }] };
  if (sql.includes("DELETE FROM users")) return { rows: [{ id: 99 }] };
  return { rows: [{ total_users: 0, total_projects: 0, total: 0 }] };
});

let server: http.Server;
let base: string;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminRouter);
  app.post("/register", registerUser);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

const request = (path: string, method = "GET", token?: string) =>
  fetch(base + path, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(3000),
  });
const sign = (options: jwt.SignOptions = { expiresIn: "1h" }) =>
  jwt.sign({ id: 1 }, process.env.JWT_SECRET!, options);

test("admin routes reject missing, malformed and expired tokens with 401", async () => {
  queries = [];
  for (const token of [undefined, "abc", sign({ expiresIn: -10 })]) {
    assert.equal((await request("/api/admin/users", "GET", token)).status, 401);
    assert.equal((await request("/api/admin/users/1", "GET", token)).status, 401);
    assert.equal((await request("/api/admin/users/99", "DELETE", token)).status, 401);
  }
  assert.deepEqual(queries, []);
});

test("admin routes reject ordinary users with 403 and accept admins", async () => {
  role = "user";
  queries = [];
  assert.equal((await request("/api/admin/users", "GET", sign())).status, 403);
  assert.equal((await request("/api/admin/users/99", "DELETE", sign())).status, 403);
  assert.ok(!queries.some((sql) => sql.includes("DELETE")));

  role = "admin";
  assert.equal((await request("/api/admin/users", "GET", sign())).status, 200);
  assert.equal((await request("/api/admin/users/99", "DELETE", sign())).status, 200);
});

test("registration never logs the password", async () => {
  const logged: unknown[] = [];
  const methods = ["log", "info", "warn", "error"] as const;
  const mocks = methods.map((m) =>
    mock.method(console, m, (...args: unknown[]) => logged.push(...args)),
  );
  try {
    const res = await fetch(`${base}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T", email: "n@example.com", password: "s3cret-value" }),
    });
    assert.equal(res.status, 201);
  } finally {
    mocks.forEach((m) => m.mock.restore());
  }
  assert.ok(!JSON.stringify(logged).includes("s3cret-value"));
});

test("pinned lookup connects with and without address family auto-selection", async () => {
  const { port } = server.address() as AddressInfo;
  for (const autoSelectFamily of [true, false]) {
    const status = await new Promise((resolve, reject) => {
      // Passed through to net.connect, but missing from http's option types.
      const options: http.RequestOptions & { autoSelectFamily: boolean } = {
        hostname: "receiver.invalid",
        port,
        path: "/api/admin/users",
        autoSelectFamily,
        lookup: createPinnedLookup("127.0.0.1", 4),
      };
      http
        .get(options, (res) => {
          res.resume();
          resolve(res.statusCode);
        })
        .on("error", reject);
    });
    assert.equal(status, 401);
  }
});

test("SSRF filter blocks private, reserved and IPv4-embedding addresses", () => {
  for (const ip of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254",
    "172.16.0.1", "172.31.255.255", "192.168.1.1", "198.18.0.1", "224.0.0.1",
    "255.255.255.255", "::", "::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe",
    "::ffff:8.8.8.8", "::127.0.0.1", "64:ff9b::7f00:1", "64:ff9b::a9fe:a9fe", "64:ff9b::a00:0",
    "64:ff9b::1", "64:ff9b::", "64:ff9b::10.0.0.1", "64:ff9b:1::808:808", "2002:7f00:1::",
    "2001::1", "2001:db8::1", "fc00::1", "fd00::1", "fe80::1", "febf::1",
    "ff02::1", "not-an-ip",
  ]) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
});

test("SSRF filter allows public addresses", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111", "2a00:1450:4001::1", "64:ff9b::689a:5969", "64:ff9b::8.8.8.8"]) {
    assert.equal(isBlockedIp(ip), false, ip);
  }
});

test("IPv6 URL brackets are removed so literals are checked", () => {
  assert.equal(isBlockedIp(hostnameForConnect(new URL("https://[::ffff:127.0.0.1]/"))), true);
  assert.equal(hostnameForConnect(new URL("https://example.com/")), "example.com");
});

test("resolveHost returns IP literals and gives up on unresponsive DNS", async () => {
  assert.deepEqual(await resolveHost("10.0.0.1"), [{ address: "10.0.0.1", family: 4 }]);
  assert.deepEqual(await resolveHost("::1"), [{ address: "::1", family: 6 }]);

  const silent = dgram.createSocket("udp4");
  await new Promise<void>((resolve) => silent.bind(0, "127.0.0.1", resolve));
  try {
    const started = Date.now();
    await assert.rejects(
      resolveHost("receiver.example", {
        timeoutMs: 200,
        servers: [`127.0.0.1:${silent.address().port}`],
      }),
      /DNS lookup failed/,
    );
    assert.ok(Date.now() - started < 1500);
  } finally {
    silent.close();
  }
});

test("resolveHost uses the system lookup when no DNS server is reachable", async () => {
  // Bind and close a socket to get a port that refuses queries.
  const probe = dgram.createSocket("udp4");
  await new Promise<void>((resolve) => probe.bind(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise<void>((resolve) => probe.close(() => resolve()));

  const addresses = await resolveHost("localhost", { servers: [`127.0.0.1:${port}`] });
  assert.ok(addresses.length > 0);
  assert.ok(addresses.every(({ address }) => isBlockedIp(address)));
});

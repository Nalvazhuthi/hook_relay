import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import app from "../app.ts";

let server: http.Server;
let baseUrl: string;

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test("allows https://hookrelayv1.vercel.app on OPTIONS preflight", async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://hookrelayv1.vercel.app",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type,Authorization",
    },
  });

  assert.equal(res.status, 204);
  assert.equal(
    res.headers.get("access-control-allow-origin"),
    "https://hookrelayv1.vercel.app",
  );
  assert.equal(res.headers.get("access-control-allow-credentials"), "true");
});

test("rejects disallowed origin on OPTIONS preflight", async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://evil.example.com",
      "Access-Control-Request-Method": "POST",
    },
  });

  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("allows localhost:3000 in non-production", async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:3000",
      "Access-Control-Request-Method": "POST",
    },
  });

  assert.equal(
    res.headers.get("access-control-allow-origin"),
    "http://localhost:3000",
  );
});

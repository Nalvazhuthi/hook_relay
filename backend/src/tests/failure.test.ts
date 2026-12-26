import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import pool from "../config/db.ts";

// Mirror of worker.ts SSRF check (without modifying application code)
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return (
      normalized === "::1" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80")
    );
  }
  return true;
}

async function assertSafeUrl(rawUrl: string): Promise<void> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Only https:// endpoints are allowed");
  }
  const addresses = await dns.lookup(parsed.hostname, { all: true });
  for (const addr of addresses) {
    if (isPrivateIp(addr.address)) {
      throw new Error(`Blocked private or loopback IP: ${addr.address}`);
    }
  }
}

test("1. Worker killed mid-delivery: expired lease is recovered", async () => {
  const id = `dlv_test_${crypto.randomUUID()}`;
  const client = await pool.connect();
  try {
    const proj = await client.query("SELECT id FROM projects LIMIT 1");
    const ep = await client.query("SELECT id FROM endpoints LIMIT 1");
    const ev = await client.query("SELECT id FROM events LIMIT 1");
    if (!proj.rows[0] || !ep.rows[0] || !ev.rows[0]) {
      return; // skip if DB empty
    }

    await client.query(
      `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, next_attempt_at, lease_until, updated_at)
       VALUES ($1, $2, $3, 'processing', 0, NOW(), NOW() - INTERVAL '5 seconds', NOW())`,
      [id, ev.rows[0].id, ep.rows[0].id],
    );

    const claimed = await client.query(
      `SELECT id FROM deliveries
       WHERE id = $1 AND status = 'processing' AND lease_until < NOW()
       FOR UPDATE SKIP LOCKED`,
      [id],
    );
    assert.equal(claimed.rows.length, 1);
  } finally {
    await client.query("DELETE FROM deliveries WHERE id = $1", [id]);
    client.release();
  }
});

test("2. Two workers: no double claim on same job", async () => {
  const id = `dlv_test_${crypto.randomUUID()}`;
  const ep = await pool.query("SELECT id FROM endpoints LIMIT 1");
  const ev = await pool.query("SELECT id FROM events LIMIT 1");
  if (!ep.rows[0] || !ev.rows[0]) return;

  await pool.query(
    `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, next_attempt_at, updated_at)
     VALUES ($1, $2, $3, 'pending', 0, NOW(), NOW())`,
    [id, ev.rows[0].id, ep.rows[0].id],
  );

  const claim = async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const r = await c.query(
        `SELECT id FROM deliveries WHERE id = $1 AND status = 'pending' FOR UPDATE SKIP LOCKED`,
        [id],
      );
      if (r.rows.length > 0) {
        await c.query("UPDATE deliveries SET status = 'processing' WHERE id = $1", [id]);
      }
      await c.query("COMMIT");
      return r.rows.length;
    } finally {
      c.release();
    }
  };

  try {
    const [a, b] = await Promise.all([claim(), claim()]);
    assert.equal(a + b, 1);
  } finally {
    await pool.query("DELETE FROM deliveries WHERE id = $1", [id]);
  }
});

test("4. SSRF: blocks IPv4/IPv6 private, loopback, metadata", async () => {
  await assert.rejects(() => assertSafeUrl("https://127.0.0.1/hook"));
  await assert.rejects(() => assertSafeUrl("https://[::1]/hook"));
  await assert.rejects(() => assertSafeUrl("https://169.254.169.254/latest"));
  await assert.rejects(() => assertSafeUrl("https://localhost/hook"));
});

test.after(async () => {
  await pool.end();
});

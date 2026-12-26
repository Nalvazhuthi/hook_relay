import crypto from "node:crypto";
import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import pool from "./config/db.ts";
import { decryptSecret } from "./utils/crypto.ts";

const REQUEST_TIMEOUT_MS = 15_000;
const LEASE_SECONDS = 30;
const POLL_INTERVAL_MS = 1_000;
const RETRY_DELAYS_SECONDS = [30, 120, 600, 3600, 21600, 86400]; // 30s, 2m, 10m, 1h, 6h, 24h

let shuttingDown = false;
let activeJob = false;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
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

async function assertSafeUrl(rawUrl: string): Promise<{ parsed: URL; ip: string; family: number }> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Only https:// endpoints are allowed");
  }
  const addresses = await dns.lookup(parsed.hostname, { all: true });
  if (addresses.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }
  for (const addr of addresses) {
    if (isPrivateIp(addr.address)) {
      throw new Error(`Blocked private or loopback IP: ${addr.address}`);
    }
  }
  return { parsed, ip: addresses[0].address, family: addresses[0].family };
}

function postPinnedHttps(
  parsed: URL,
  ip: string,
  family: number,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: "POST",
        headers: {
          ...headers,
          "Content-Length": Buffer.byteLength(body, "utf8"),
        },
        lookup: (_host, _opts, cb) => cb(null, ip, family),
        servername: parsed.hostname,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function signPayload(
  secret: string,
  eventId: string,
  timestamp: string,
  rawBody: string,
): string {
  const toSign = `${eventId}.${timestamp}.${rawBody}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(toSign)
    .digest("base64");
  return `v1,${sig}`;
}

function getNextRetryDate(attemptCount: number): Date | null {
  if (attemptCount >= RETRY_DELAYS_SECONDS.length) {
    return null;
  }
  const baseSeconds = RETRY_DELAYS_SECONDS[attemptCount];
  const jitter = Math.floor(Math.random() * Math.max(1, baseSeconds * 0.1));
  return new Date(Date.now() + (baseSeconds + jitter) * 1000);
}

async function claimNextDelivery() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const claimResult = await client.query(
      `SELECT d.id, d.event_id, d.endpoint_id, d.attempt_count,
              e.type AS event_type, e.payload,
              ep.url, ep.encrypted_secret
       FROM deliveries d
       INNER JOIN events e ON e.id = d.event_id
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       WHERE ep.status = 'active'
         AND (
           (d.status = 'pending' AND d.next_attempt_at <= NOW())
           OR (d.status = 'processing' AND d.lease_until < NOW())
         )
         AND (
           ep.concurrency_limit IS NULL
           OR (
             SELECT COUNT(*) FROM deliveries d2
             WHERE d2.endpoint_id = ep.id AND d2.status = 'processing'
           ) < ep.concurrency_limit
         )
       ORDER BY d.next_attempt_at ASC
       LIMIT 1
       FOR UPDATE OF d SKIP LOCKED`,
    );

    if (claimResult.rows.length === 0) {
      await client.query("COMMIT");
      return null;
    }

    const job = claimResult.rows[0];

    await client.query(
      `UPDATE deliveries
       SET status = 'processing',
           lease_until = NOW() + ($1 || ' seconds')::interval,
           updated_at = NOW()
       WHERE id = $2`,
      [LEASE_SECONDS, job.id],
    );

    await client.query("COMMIT");
    return job;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function processJob(job: {
  id: string;
  event_id: string;
  endpoint_id: string;
  attempt_count: number;
  event_type: string;
  payload: unknown;
  url: string;
  encrypted_secret: string;
}) {
  const start = Date.now();
  let statusCode: number | null = null;
  let errorMsg: string | null = null;
  let responseBody: string | null = null;

  try {
    const { parsed, ip, family } = await assertSafeUrl(job.url);

    const secret = decryptSecret(job.encrypted_secret);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const rawBody = JSON.stringify({
      id: job.event_id,
      type: job.event_type,
      data: job.payload,
    });
    const signature = signPayload(secret, job.event_id, timestamp, rawBody);

    const res = await postPinnedHttps(
      parsed,
      ip,
      family,
      {
        "Content-Type": "application/json",
        "webhook-id": job.event_id,
        "webhook-timestamp": timestamp,
        "webhook-signature": signature,
      },
      rawBody,
      REQUEST_TIMEOUT_MS,
    );

    statusCode = res.status;
    responseBody = res.text.slice(0, 1000);

    if (res.status >= 200 && res.status < 300) {
      await pool.query(
        `UPDATE deliveries
         SET status = 'succeeded', lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
         WHERE id = $1`,
        [job.id],
      );
    } else if (res.status === 410) {
      await pool.query(
        "UPDATE endpoints SET status = 'disabled', updated_at = NOW() WHERE id = $1",
        [job.endpoint_id],
      );
      await pool.query(
        `UPDATE deliveries
         SET status = 'dead', lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
         WHERE id = $1`,
        [job.id],
      );
      errorMsg = "Endpoint returned 410 Gone and was disabled";
    } else {
      errorMsg = `HTTP ${res.status}`;
      const nextRetry = getNextRetryDate(job.attempt_count);
      if (nextRetry) {
        await pool.query(
          `UPDATE deliveries
           SET status = 'pending', next_attempt_at = $1, lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
           WHERE id = $2`,
          [nextRetry, job.id],
        );
      } else {
        await pool.query(
          `UPDATE deliveries
           SET status = 'dead', lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
           WHERE id = $1`,
          [job.id],
        );
      }
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Unknown delivery error";
    const nextRetry = getNextRetryDate(job.attempt_count);
    if (nextRetry) {
      await pool.query(
        `UPDATE deliveries
         SET status = 'pending', next_attempt_at = $1, lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
         WHERE id = $2`,
        [nextRetry, job.id],
      );
    } else {
      await pool.query(
        `UPDATE deliveries
         SET status = 'dead', lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
         WHERE id = $1`,
        [job.id],
      );
    }
  } finally {
    const durationMs = Date.now() - start;
    await pool.query(
      `INSERT INTO delivery_attempts (id, delivery_id, status_code, duration_ms, error, response_body)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        `att_${crypto.randomUUID()}`,
        job.id,
        statusCode,
        durationMs,
        errorMsg,
        responseBody,
      ],
    );
  }
}

async function runLoop() {
  console.log("HookRelay worker started");
  while (!shuttingDown) {
    try {
      const job = await claimNextDelivery();
      if (!job) {
        await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
        continue;
      }
      activeJob = true;
      await processJob(job);
      activeJob = false;
    } catch (err) {
      activeJob = false;
      console.error("Worker loop error:", err);
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
  }
}

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Shutting down worker gracefully...");
  while (activeJob) {
    await new Promise((r) => setTimeout(r, 100));
  }
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

runLoop();

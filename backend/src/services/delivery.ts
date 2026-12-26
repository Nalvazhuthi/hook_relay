import crypto from "node:crypto";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { Pool, PoolClient } from "pg";
import { publicApiUrl } from "../config/env.ts";
import type { DeliveryJob } from "../queue.ts";
import { decryptSecret } from "../utils/crypto.ts";
import { signPayload } from "../utils/signing.ts";
import {
  createPinnedLookup,
  hostnameForConnect,
  isBlockedIp,
  resolveHost,
} from "../utils/ssrf.ts";

/** Covers the DNS lookup, connection and response. Must stay below LEASE_SECONDS. */
export const DELIVERY_TIMEOUT_MS = 15_000;
export const MAX_RESPONSE_BYTES = 16 * 1024;
export const RETRY_DELAYS_SECONDS = [30, 120, 600, 3600, 21600, 86400]; // 30s, 2m, 10m, 1h, 6h, 24h
export const ALERT_AFTER_FAILURES = 5;
const STORED_RESPONSE_CHARS = 1000;

export type DeliveryOptions = {
  timeoutMs?: number;
  maxResponseBytes?: number;
  /** These three exist so tests can deliver to a local HTTPS server. */
  resolve?: typeof resolveHost;
  isBlocked?: typeof isBlockedIp;
  ca?: string | Buffer;
};

type Target = {
  url: URL;
  address?: { address: string; family: number };
};

async function resolveTarget(rawUrl: string, options: DeliveryOptions): Promise<Target> {
  const url = new URL(rawUrl);
  if (
    url.origin === new URL(publicApiUrl()).origin &&
    /^\/inbox\/inb_[a-zA-Z0-9-]+$/.test(url.pathname)
  ) {
    // In Docker the worker reaches the API at a different address than browsers do.
    return { url: new URL(url.pathname, process.env.INTERNAL_API_URL || url.origin) };
  }
  if (url.protocol !== "https:") {
    throw new Error("Only https:// endpoints are allowed");
  }
  const addresses = await (options.resolve ?? resolveHost)(hostnameForConnect(url));
  if (addresses.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }
  for (const { address } of addresses) {
    if ((options.isBlocked ?? isBlockedIp)(address)) {
      throw new Error(`Blocked private or reserved IP: ${address}`);
    }
  }
  return { url, address: addresses[0] };
}

function post(
  { url, address }: Target,
  headers: Record<string, string>,
  body: string,
  signal: AbortSignal,
  options: DeliveryOptions,
): Promise<{ status: number; text: string }> {
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  return new Promise((resolve, reject) => {
    const hostname = hostnameForConnect(url);
    const transport = url.protocol === "http:" ? http : https;
    const req = transport.request(
      {
        hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body, "utf8") },
        agent: false,
        signal,
        ...(options.ca ? { ca: options.ca } : {}),
        ...(address
          ? {
              lookup: createPinnedLookup(address.address, address.family),
              // SNI does not allow IP addresses
              ...(net.isIP(hostname) ? {} : { servername: hostname }),
            }
          : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        // The status decides the outcome, so a cut-off or endless body changes nothing.
        const finish = () => {
          resolve({
            status: res.statusCode ?? 0,
            text: Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8"),
          });
          req.destroy();
        };
        // A deadline that passes during the body is reported on the request first.
        req.off("error", reject);
        req.on("error", finish);
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= maxBytes) finish();
        });
        res.on("end", finish);
        res.on("error", finish);
        res.on("close", finish);
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

type Outcome = { status: number | null; error: string | null; body: string | null };

async function send(job: DeliveryJob, options: DeliveryOptions): Promise<Outcome> {
  const timeoutMs = options.timeoutMs ?? DELIVERY_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  const timedOut = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
  });
  // If the response wins the race, this rejection has no other listener.
  timedOut.catch(() => {});

  try {
    const target = await Promise.race([resolveTarget(job.url, options), timedOut]);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    // The payload is inserted as text, because parsing it would round large numbers.
    const body = `{"id":${JSON.stringify(job.event_id)},"type":${JSON.stringify(job.event_type)},"data":${job.payload}}`;
    const secrets = [decryptSecret(job.encrypted_secret)];
    if (
      job.previous_encrypted_secret &&
      job.previous_secret_expires_at &&
      new Date(job.previous_secret_expires_at) > new Date()
    ) {
      secrets.push(decryptSecret(job.previous_encrypted_secret));
    }
    const response = await post(
      target,
      {
        "Content-Type": "application/json",
        "webhook-id": job.event_id,
        "webhook-timestamp": timestamp,
        "webhook-signature": secrets
          .map((secret) => signPayload(secret, job.event_id, timestamp, body))
          .join(" "),
      },
      body,
      signal,
      options,
    );
    const ok = response.status >= 200 && response.status < 300;
    return {
      status: response.status,
      // PostgreSQL text can't hold null characters.
      body: response.text.replaceAll("\0", "").slice(0, STORED_RESPONSE_CHARS),
      error: ok
        ? null
        : response.status === 410
          ? "Endpoint returned 410 Gone and was disabled"
          : `HTTP ${response.status}`,
    };
  } catch (err) {
    const error = signal.aborted
      ? `No response within ${timeoutMs / 1000} seconds`
      : err instanceof Error
        ? err.message
        : "Unknown delivery error";
    return { status: null, error, body: null };
  }
}

function nextRetryDate(attemptCount: number): Date | null {
  const baseSeconds = RETRY_DELAYS_SECONDS[attemptCount];
  if (baseSeconds === undefined) return null;
  const jitter = Math.floor(Math.random() * Math.max(1, baseSeconds * 0.1));
  return new Date(Date.now() + (baseSeconds + jitter) * 1000);
}

async function updateEndpointHealth(client: PoolClient, job: DeliveryJob, outcome: Outcome) {
  if (outcome.error === null) {
    await client.query(
      `UPDATE endpoints
       SET consecutive_failures = 0, failing_since = NULL,
           pending_alert = NULLIF(pending_alert, 'failing')
       WHERE id = $1 AND consecutive_failures > 0`,
      [job.endpoint_id],
    );
    return;
  }
  if (outcome.status === 410) {
    await client.query(
      `UPDATE endpoints
       SET status = 'disabled', pending_alert = 'disabled', updated_at = NOW()
       WHERE id = $1 AND status = 'active'`,
      [job.endpoint_id],
    );
    return;
  }
  // One alert when an outage starts, then at most one a day while it lasts.
  const alertDue = `(consecutive_failures + 1 >= $2
    AND (failure_alerted_at IS NULL OR failure_alerted_at < NOW() - INTERVAL '24 hours'))`;
  await client.query(
    `UPDATE endpoints
     SET consecutive_failures = consecutive_failures + 1,
         failing_since = COALESCE(failing_since, NOW()),
         pending_alert = CASE WHEN ${alertDue} THEN 'failing' ELSE pending_alert END,
         failure_alerted_at = CASE WHEN ${alertDue} THEN NOW() ELSE failure_alerted_at END
     WHERE id = $1 AND status = 'active'`,
    [job.endpoint_id, ALERT_AFTER_FAILURES],
  );
}

/** Sends one delivery, then records the attempt and what happens next. */
export async function processDelivery(
  pool: Pool,
  job: DeliveryJob,
  options: DeliveryOptions = {},
) {
  const start = Date.now();
  const outcome = await send(job, options);
  const durationMs = Date.now() - start;

  const retryAt =
    outcome.error === null || outcome.status === 410
      ? null
      : nextRetryDate(job.attempt_count);
  const status = outcome.error === null ? "succeeded" : retryAt ? "pending" : "dead";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // The delivery is gone if someone deleted its endpoint while it was being sent.
    const updated = await client.query(
      `UPDATE deliveries
       SET status = $1::"DeliveryStatus", next_attempt_at = COALESCE($2::timestamptz, next_attempt_at),
           lease_until = NULL, attempt_count = attempt_count + 1, updated_at = NOW()
       WHERE id = $3`,
      [status, retryAt, job.id],
    );
    if (updated.rowCount) {
      await client.query(
        `INSERT INTO delivery_attempts (id, delivery_id, status_code, duration_ms, error, response_body)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          `att_${crypto.randomUUID()}`,
          job.id,
          outcome.status,
          durationMs,
          outcome.error,
          outcome.body,
        ],
      );
      await updateEndpointHealth(client, job, outcome);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

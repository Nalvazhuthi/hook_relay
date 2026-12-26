import crypto from "node:crypto";
import type { PoolClient } from "pg";
import pool from "../config/db.ts";
import { withTransaction } from "../config/transaction.ts";
import { FAILED_SQL, HELD_UNTIL_ENABLED_SQL } from "../deliveryStatus.ts";
import { encryptSecret } from "../utils/crypto.ts";
import { ApiError, invalid, notFound } from "../utils/errors.ts";
import { generateSigningSecret } from "../utils/signing.ts";
import {
  parseCustomerId,
  parseEndpointUrl,
  parseSubscriptions,
  parseTime,
  rejectUnknownFields,
  toPage,
  type Page,
} from "../utils/validation.ts";

// Shared by the API-key routes and the dashboard routes. Callers must already have
// checked access to the project.

const ENDPOINT_COLUMNS = `
  e.id, e.url, e.status, e.customer_id, e.rate_limit, e.concurrency_limit,
  e.failing_since, e.created_at,
  CASE WHEN e.previous_secret_expires_at > NOW()
       THEN e.previous_secret_expires_at END AS previous_secret_expires_at,
  ARRAY(SELECT s.event_type FROM subscriptions s
        WHERE s.endpoint_id = e.id ORDER BY s.event_type) AS subscriptions`;

type Body = Record<string, unknown>;

async function saveSubscriptions(client: PoolClient, endpointId: string, types: string[]) {
  await client.query("DELETE FROM subscriptions WHERE endpoint_id = $1", [endpointId]);
  for (const type of types) {
    await client.query(
      "INSERT INTO subscriptions (id, endpoint_id, event_type) VALUES ($1, $2, $3)",
      [crypto.randomUUID(), endpointId, type],
    );
  }
}

export async function listEndpoints(projectId: string, page: Page, customerId: string | null) {
  const { rows } = await pool.query(
    `SELECT ${ENDPOINT_COLUMNS}, e.created_at::text AS sort_key
     FROM endpoints e
     WHERE e.project_id = $1 AND e.deleted_at IS NULL
       AND ($2::text IS NULL OR e.customer_id = $2)
       AND ($3::timestamp IS NULL OR (e.created_at, e.id) < ($3::timestamp, $4))
     ORDER BY e.created_at DESC, e.id DESC
     LIMIT $5`,
    [projectId, customerId, page.after?.[0] ?? null, page.after?.[1] ?? null, page.limit + 1],
  );
  const { items, nextCursor } = toPage(rows, page.limit);
  return { endpoints: items, nextCursor };
}

export async function getEndpoint(projectId: string, endpointId: string) {
  const { rows } = await pool.query(
    `SELECT ${ENDPOINT_COLUMNS} FROM endpoints e
     WHERE e.id = $1 AND e.project_id = $2 AND e.deleted_at IS NULL`,
    [endpointId, projectId],
  );
  if (!rows[0]) throw notFound("Endpoint");
  return rows[0];
}

export async function createEndpoint(projectId: string, body: Body) {
  rejectUnknownFields(body, ["url", "subscriptions", "customerId"]);
  const url = parseEndpointUrl(body.url);
  const subscriptions = parseSubscriptions(body.subscriptions ?? []);
  const customerId = parseCustomerId(body.customerId);
  const id = `ep_${crypto.randomUUID()}`;
  const signingSecret = generateSigningSecret();

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO endpoints (id, project_id, url, encrypted_secret, customer_id, status, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'active', NOW())`,
      [id, projectId, url, encryptSecret(signingSecret), customerId],
    );
    await saveSubscriptions(client, id, subscriptions);
  });
  return { endpoint: await getEndpoint(projectId, id), signingSecret };
}

/** Changes only the fields that are present. */
export async function updateEndpoint(projectId: string, endpointId: string, body: Body) {
  rejectUnknownFields(body, ["url", "subscriptions", "customerId", "status"]);
  const url = body.url === undefined ? null : parseEndpointUrl(body.url);
  const subscriptions =
    body.subscriptions === undefined ? null : parseSubscriptions(body.subscriptions);
  const customerId = parseCustomerId(body.customerId);
  const { status } = body;
  if (status !== undefined && status !== "active" && status !== "disabled") {
    throw invalid("status", "Status must be 'active' or 'disabled'");
  }

  await withTransaction(async (client) => {
    // A new URL or a re-enabled endpoint starts with a clean failure count.
    const updated = await client.query(
      `UPDATE endpoints
       SET url = COALESCE($1, url),
           status = COALESCE($2::"EndpointStatus", status),
           customer_id = CASE WHEN $3 THEN $4 ELSE customer_id END,
           consecutive_failures = CASE WHEN $5 THEN 0 ELSE consecutive_failures END,
           failing_since = CASE WHEN $5 THEN NULL ELSE failing_since END,
           failure_alerted_at = CASE WHEN $5 THEN NULL ELSE failure_alerted_at END,
           updated_at = NOW()
       WHERE id = $6 AND project_id = $7 AND deleted_at IS NULL`,
      [
        url,
        status ?? null,
        body.customerId !== undefined,
        customerId,
        url !== null || status === "active",
        endpointId,
        projectId,
      ],
    );
    if (!updated.rowCount) throw notFound("Endpoint");
    if (subscriptions) await saveSubscriptions(client, endpointId, subscriptions);
    if (status === "active") {
      // Send what arrived while the endpoint was disabled.
      await client.query(
        `UPDATE deliveries SET next_attempt_at = NOW(), updated_at = NOW()
         WHERE endpoint_id = $1 AND status = 'pending'
           AND next_attempt_at = ${HELD_UNTIL_ENABLED_SQL}`,
        [endpointId],
      );
    }
  });
  return getEndpoint(projectId, endpointId);
}

/** Past events keep showing what was sent. The cleanup job removes the row with the last of them. */
export async function deleteEndpoint(projectId: string, endpointId: string) {
  await withTransaction(async (client) => {
    const deleted = await client.query(
      `UPDATE endpoints
       SET deleted_at = NOW(), status = 'disabled', pending_alert = NULL, updated_at = NOW(),
           encrypted_secret = '', previous_encrypted_secret = NULL, previous_secret_expires_at = NULL
       WHERE id = $1 AND project_id = $2 AND deleted_at IS NULL`,
      [endpointId, projectId],
    );
    if (!deleted.rowCount) throw notFound("Endpoint");
    await client.query("DELETE FROM subscriptions WHERE endpoint_id = $1", [endpointId]);
    await client.query("DELETE FROM test_inboxes WHERE endpoint_id = $1", [endpointId]);
  });
}

/**
 * The previous secret keeps working for a while. Only one can be kept, so rotating again
 * in that time would break receivers that still use it: `replacePrevious` must allow that.
 */
export async function rotateSecret(projectId: string, endpointId: string, body: Body) {
  rejectUnknownFields(body, ["replacePrevious"]);
  const signingSecret = generateSigningSecret();
  const graceHours = Number(process.env.SECRET_ROTATION_GRACE_HOURS || 24);
  const result = await pool.query(
    `UPDATE endpoints
     SET previous_encrypted_secret = encrypted_secret,
         previous_secret_expires_at = $1::timestamptz,
         encrypted_secret = $2,
         updated_at = NOW()
     WHERE id = $3 AND project_id = $4 AND deleted_at IS NULL
       AND ($5 OR previous_secret_expires_at IS NULL OR previous_secret_expires_at <= NOW())`,
    [
      new Date(Date.now() + graceHours * 60 * 60 * 1000),
      encryptSecret(signingSecret),
      endpointId,
      projectId,
      body.replacePrevious === true,
    ],
  );
  if (!result.rowCount) {
    await getEndpoint(projectId, endpointId); // throws if it doesn't exist
    throw new ApiError(
      409,
      "rotation_in_progress",
      "The previous secret still works, so receivers can switch. Rotating again would stop it now. To do that anyway, send replacePrevious: true.",
    );
  }
  return signingSecret;
}

/**
 * Queues every failed delivery for one endpoint again, for events sent in a time range.
 * This includes deliveries waiting for their next retry, which can be hours away.
 */
export async function replayFailed(projectId: string, endpointId: string, body: Body) {
  rejectUnknownFields(body, ["since", "until"]);
  const since = parseTime("since", body.since);
  const until = parseTime("until", body.until);
  if (!since) throw invalid("since", "since is required: the start of the period to replay");
  if (until && until <= since) throw invalid("until", "until must be later than since");

  const endpoint = await getEndpoint(projectId, endpointId);
  if (endpoint.status !== "active") {
    throw new ApiError(
      409,
      "endpoint_disabled",
      "This endpoint is disabled. Enable it, then replay.",
    );
  }
  const result = await pool.query(
    `UPDATE deliveries d
     SET status = 'pending', attempt_count = 0, next_attempt_at = NOW(),
         lease_until = NULL, updated_at = NOW()
     WHERE d.endpoint_id = $1 AND ${FAILED_SQL}
       AND created_at >= $2::timestamptz AND ($3::timestamptz IS NULL OR created_at < $3::timestamptz)`,
    [endpointId, since, until],
  );
  return result.rowCount ?? 0;
}

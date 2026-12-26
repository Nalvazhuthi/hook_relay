import type { Pool } from "pg";
import { ApiError, notFound } from "./utils/errors.ts";

/**
 * Due time of deliveries that wait for a disabled endpoint or a suspended user. It keeps
 * them out of the worker's search for due work. Enabling the endpoint makes them due.
 */
export const HELD_UNTIL_ENABLED_SQL = "'infinity'::timestamp";

/** Failed deliveries: out of retries, or waiting for the next one. Needs `d` in scope. */
export const FAILED_SQL =
  "(d.status = 'dead' OR (d.status = 'pending' AND d.attempt_count > 0))";

/**
 * Status shown for a delivery. Needs `d` (deliveries) and `ep` (endpoints) in scope.
 * The worker skips disabled endpoints, so their unfinished deliveries are "paused":
 * they resume when the endpoint is enabled again. Deleting the endpoint cancels them.
 * "retrying" means that at least one attempt failed and another one is planned.
 */
export const DELIVERY_STATUS_SQL = `
  CASE
    WHEN ep.status = 'disabled'
      AND (d.status = 'pending' OR (d.status = 'processing' AND d.lease_until < NOW()))
    THEN CASE WHEN ep.deleted_at IS NULL THEN 'paused' ELSE 'canceled' END
    WHEN d.status = 'pending' AND d.attempt_count > 0 THEN 'retrying'
    ELSE d.status::text
  END`;

/**
 * Status shown for an event. Needs `e` (events) in scope. With several deliveries, the
 * one needing the most attention wins, so a success never hides a failure.
 */
export const EVENT_STATUS_SQL = `
  COALESCE(
    (SELECT s.status
     FROM (
       SELECT ${DELIVERY_STATUS_SQL} AS status
       FROM deliveries d
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       WHERE d.event_id = e.id
     ) s
     ORDER BY array_position(
       ARRAY['dead', 'paused', 'retrying', 'processing', 'pending', 'succeeded', 'canceled'], s.status
     )
     LIMIT 1),
    'no_subscribers'
  )`;

/** Queues a delivery again. The caller must already have checked access to the project. */
export async function replayOrThrow(
  pool: Pool,
  deliveryId: string,
  projectId: string,
): Promise<Record<string, unknown>> {
  const updated = await pool.query(
    `UPDATE deliveries d
     SET status = 'pending',
         attempt_count = 0,
         next_attempt_at = NOW(),
         lease_until = NULL,
         updated_at = NOW()
     FROM events e, endpoints ep
     WHERE d.id = $1
       AND d.event_id = e.id
       AND e.project_id = $2
       AND ep.id = d.endpoint_id
       AND ep.status = 'active'
     RETURNING d.id, d.event_id, d.endpoint_id, d.status, d.attempt_count, d.next_attempt_at`,
    [deliveryId, projectId],
  );
  if (updated.rows.length > 0) {
    return updated.rows[0];
  }

  const existing = await pool.query(
    `SELECT ep.deleted_at FROM deliveries d
     INNER JOIN events e ON e.id = d.event_id
     INNER JOIN endpoints ep ON ep.id = d.endpoint_id
     WHERE d.id = $1 AND e.project_id = $2`,
    [deliveryId, projectId],
  );
  if (existing.rows.length === 0) throw notFound("Delivery");
  if (existing.rows[0].deleted_at) {
    throw new ApiError(409, "endpoint_deleted", "This delivery's endpoint was deleted.");
  }
  throw new ApiError(
    409,
    "endpoint_disabled",
    "This delivery's endpoint is disabled. Enable the endpoint, then replay.",
  );
}

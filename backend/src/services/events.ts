import pool from "../config/db.ts";
import { DELIVERY_STATUS_SQL, EVENT_STATUS_SQL } from "../deliveryStatus.ts";
import { invalid, notFound } from "../utils/errors.ts";
import { toPage, type Page } from "../utils/validation.ts";

// Shared by the API-key routes and the dashboard routes. Callers must already have
// checked access to the project.

const EVENT_STATUSES = [
  "pending",
  "processing",
  "retrying",
  "succeeded",
  "paused",
  "dead",
  "canceled",
  "no_subscribers",
];
const RANGES: Record<string, string | null> = {
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
  all: null,
};

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

export async function listEvents(
  projectId: string,
  page: Page,
  query: Record<string, unknown>,
) {
  const status = text(query.status);
  if (status && !EVENT_STATUSES.includes(status)) {
    throw invalid("status", `status must be one of: ${EVENT_STATUSES.join(", ")}`);
  }
  const range = text(query.range) ?? "all";
  if (!(range in RANGES)) {
    throw invalid("range", `range must be one of: ${Object.keys(RANGES).join(", ")}`);
  }
  // Searching for "%" or "_" should find those characters.
  const search = text(query.q)?.replace(/[\\%_]/g, "\\$&") ?? null;

  const { rows } = await pool.query(
    `SELECT * FROM (
       SELECT e.id, e.type, e.customer_id, e.created_at, e.created_at::text AS sort_key,
              ${EVENT_STATUS_SQL} AS status
       FROM events e
       WHERE e.project_id = $1
         AND ($2::text IS NULL OR e.type ILIKE '%' || $2 || '%' OR e.id ILIKE '%' || $2 || '%')
         AND ($3::text IS NULL OR e.type = $3)
         AND ($4::text IS NULL OR e.customer_id = $4)
         AND ($5::text IS NULL OR e.created_at >= NOW() - $5::interval)
         AND ($6::timestamp IS NULL OR (e.created_at, e.id) < ($6::timestamp, $7))
     ) sub
     WHERE ($8::text IS NULL OR sub.status = $8)
     ORDER BY sub.created_at DESC, sub.id DESC
     LIMIT $9`,
    [
      projectId,
      search,
      text(query.type),
      text(query.customerId),
      RANGES[range],
      page.after?.[0] ?? null,
      page.after?.[1] ?? null,
      status,
      page.limit + 1,
    ],
  );
  const { items, nextCursor } = toPage(rows, page.limit);
  return { events: items, nextCursor };
}

export async function getEvent(projectId: string, eventId: string) {
  const { rows } = await pool.query(
    `SELECT e.id, e.type, e.payload, e.payload::text AS payload_text, e.customer_id, e.idempotency_key, e.created_at,
            ${EVENT_STATUS_SQL} AS status
     FROM events e
     WHERE e.id = $1 AND e.project_id = $2`,
    [eventId, projectId],
  );
  if (!rows[0]) throw notFound("Event");

  const deliveries = await pool.query(
    `SELECT d.id, d.endpoint_id, ep.url AS endpoint_url,
            CASE WHEN ep.deleted_at IS NULL THEN ep.status::text ELSE 'deleted' END AS endpoint_status,
            ${DELIVERY_STATUS_SQL} AS status, d.attempt_count, d.next_attempt_at, d.created_at,
            COALESCE(
              (SELECT json_agg(
                json_build_object(
                  'id', da.id,
                  'status_code', da.status_code,
                  'duration_ms', da.duration_ms,
                  'error', da.error,
                  'response_body', da.response_body,
                  'created_at', da.created_at
                ) ORDER BY da.created_at DESC
              )
              FROM delivery_attempts da WHERE da.delivery_id = d.id),
              '[]'::json
            ) AS attempts
     FROM deliveries d
     INNER JOIN endpoints ep ON ep.id = d.endpoint_id
     WHERE d.event_id = $1
     ORDER BY d.created_at DESC`,
    [eventId],
  );
  return { event: rows[0], deliveries: deliveries.rows };
}

/** Deliveries that ran out of retries. */
export async function listFailedDeliveries(
  projectId: string,
  page: Page,
  endpointId: string | null,
) {
  const { rows } = await pool.query(
    `SELECT d.id, d.event_id, d.endpoint_id, d.attempt_count, d.updated_at,
            d.updated_at::text AS sort_key,
            e.type AS event_type, ep.url AS endpoint_url, ep.status AS endpoint_status,
            last.error AS last_error, last.status_code AS last_status_code
     FROM deliveries d
     INNER JOIN events e ON e.id = d.event_id
     INNER JOIN endpoints ep ON ep.id = d.endpoint_id
     LEFT JOIN LATERAL (
       SELECT da.error, da.status_code FROM delivery_attempts da
       WHERE da.delivery_id = d.id ORDER BY da.created_at DESC LIMIT 1
     ) last ON TRUE
     WHERE e.project_id = $1 AND d.status = 'dead' AND ep.deleted_at IS NULL
       AND ($2::text IS NULL OR d.endpoint_id = $2)
       AND ($3::timestamp IS NULL OR (d.updated_at, d.id) < ($3::timestamp, $4))
     ORDER BY d.updated_at DESC, d.id DESC
     LIMIT $5`,
    [projectId, endpointId, page.after?.[0] ?? null, page.after?.[1] ?? null, page.limit + 1],
  );
  const { items, nextCursor } = toPage(rows, page.limit);
  return { deliveries: items, nextCursor };
}

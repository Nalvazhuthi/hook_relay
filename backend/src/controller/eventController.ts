import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { HELD_UNTIL_ENABLED_SQL } from "../deliveryStatus.ts";
import { getEvent, listEvents as findEvents } from "../services/events.ts";
import { ApiError, invalid } from "../utils/errors.ts";
import { parseCustomerId, parsePage, rejectUnknownFields } from "../utils/validation.ts";

const MAX_PAYLOAD_BYTES = 256 * 1024; // 256 KB

// PostgreSQL's codes for broken Unicode or null characters, and for numbers out of range.
const UNSTORABLE_JSON = ["22P05", "22003"];

export const ingestEvent = asyncHandler(async (req: Request, res: Response) => {
  const { type, payload } = req.body || {};
  rejectUnknownFields(req.body || {}, ["type", "payload", "customerId", "idempotencyKey"]);
  const idempotencyKey =
    (req.headers["idempotency-key"] as string | undefined)?.trim() ||
    (req.body?.idempotencyKey as string | undefined)?.trim() ||
    null;

  if (typeof type !== "string" || !type.trim()) {
    throw invalid("type", "Event 'type' is required");
  }

  if (payload === undefined || typeof payload !== "object" || payload === null) {
    throw invalid("payload", "Event 'payload' must be a JSON object or list");
  }

  const payloadSize = Buffer.byteLength(JSON.stringify(payload), "utf8");
  if (payloadSize > MAX_PAYLOAD_BYTES) {
    throw new ApiError(413, "payload_too_large", "Payload exceeds 256 KB limit", {
      field: "payload",
    });
  }
  const customerId = parseCustomerId(req.body.customerId);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // The unique index decides which concurrent request creates the event. The others
    // wait here for it to commit, then insert nothing. NULL keys never conflict.
    const eventId = `evt_${crypto.randomUUID()}`;
    const eventType = type.trim();
    // PostgreSQL takes the payload out of the request text, so it is stored unchanged.
    const bodyJson = req.rawBody ?? JSON.stringify(req.body);
    const inserted = await client.query(
      `INSERT INTO events (id, project_id, type, payload, idempotency_key, customer_id)
       VALUES ($1, $2, $3, $4::json -> 'payload', $5, $6)
       ON CONFLICT (project_id, idempotency_key) DO NOTHING`,
      [eventId, req.projectId, eventType, bodyJson, idempotencyKey, customerId],
    );

    if (inserted.rowCount === 0) {
      // jsonb equality ignores key order and whitespace.
      const existing = await client.query(
        `SELECT id, (type = $3 AND payload::jsonb = ($4::json -> 'payload')::jsonb
                     AND customer_id IS NOT DISTINCT FROM $5) AS same_event
         FROM events
         WHERE project_id = $1 AND idempotency_key = $2`,
        [req.projectId, idempotencyKey, eventType, bodyJson, customerId],
      );
      await client.query("ROLLBACK");

      const { id, same_event: sameEvent } = existing.rows[0];
      if (!sameEvent) {
        res.status(409).json({
          code: "idempotency_conflict",
          message:
            "This idempotency key was already used for an event with a different type, payload or customer",
          eventId: id,
        });
        return;
      }
      res.status(202).json({ eventId: id, deduplicated: true });
      return;
    }

    let deliveriesCreated = 0;
    // Disabled endpoints are included: their deliveries wait until they are enabled.
    // Customers must match exactly, so one customer's events never reach another's endpoint.
    const endpointsResult = await client.query(
      `SELECT e.id, e.status
       FROM endpoints e
       INNER JOIN subscriptions s ON s.endpoint_id = e.id
       WHERE e.project_id = $1
         AND s.event_type = $2
         AND e.customer_id IS NOT DISTINCT FROM $3`,
      [req.projectId, eventType, customerId],
    );

    for (const row of endpointsResult.rows) {
      let { status } = row;
      if (status === "disabled") {
        // The lock makes enabling the endpoint wait for this event, so it can't miss it.
        const locked = await client.query(
          "SELECT status FROM endpoints WHERE id = $1 FOR SHARE",
          [row.id],
        );
        status = locked.rows[0]?.status;
        if (!status) continue; // deleted in the meantime
      }
      await client.query(
        `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, next_attempt_at, updated_at)
         VALUES ($1, $2, $3, 'pending', 0,
                 CASE WHEN $4 THEN ${HELD_UNTIL_ENABLED_SQL} ELSE NOW() END, NOW())`,
        [`dlv_${crypto.randomUUID()}`, eventId, row.id, status === "disabled"],
      );
      deliveriesCreated += 1;
    }

    await client.query("COMMIT");

    res.status(202).json({
      eventId,
      deliveriesCreated,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    if (UNSTORABLE_JSON.includes((err as { code?: string }).code ?? "")) {
      throw invalid(
        "payload",
        "Event 'payload' contains a null character, broken Unicode or a number that is too large",
      );
    }
    throw err;
  } finally {
    client.release();
  }
});

export const listEvents = asyncHandler(async (req: Request, res: Response) => {
  res.json(await findEvents(req.projectId!, parsePage(req.query), req.query));
});

export const getEventById = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getEvent(req.projectId!, req.params.id as string));
});

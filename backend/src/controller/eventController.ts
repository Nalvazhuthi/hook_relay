import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";

const MAX_PAYLOAD_BYTES = 256 * 1024; // 256 KB

export const ingestEvent = asyncHandler(async (req: Request, res: Response) => {
  const { type, payload } = req.body || {};
  const idempotencyKey =
    (req.headers["idempotency-key"] as string | undefined)?.trim() ||
    (req.body?.idempotencyKey as string | undefined)?.trim() ||
    null;

  if (!type || typeof type !== "string") {
    res.status(400).json({ message: "Event 'type' is required" });
    return;
  }

  if (payload === undefined || typeof payload !== "object" || payload === null) {
    res.status(400).json({ message: "Event 'payload' must be a JSON object" });
    return;
  }

  const payloadSize = Buffer.byteLength(JSON.stringify(payload), "utf8");
  if (payloadSize > MAX_PAYLOAD_BYTES) {
    res.status(413).json({ message: "Payload exceeds 256 KB limit" });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (idempotencyKey) {
      const existing = await client.query(
        "SELECT id FROM events WHERE project_id = $1 AND idempotency_key = $2",
        [req.projectId, idempotencyKey],
      );
      if (existing.rows.length > 0) {
        await client.query("ROLLBACK");
        res.status(202).json({
          eventId: existing.rows[0].id,
          deduplicated: true,
        });
        return;
      }
    }

    const eventId = `evt_${crypto.randomUUID()}`;
    await client.query(
      `INSERT INTO events (id, project_id, type, payload, idempotency_key)
       VALUES ($1, $2, $3, $4, $5)`,
      [eventId, req.projectId, type.trim(), JSON.stringify(payload), idempotencyKey],
    );

    const endpointsResult = await client.query(
      `SELECT DISTINCT e.id
       FROM endpoints e
       INNER JOIN subscriptions s ON s.endpoint_id = e.id
       WHERE e.project_id = $1
         AND e.status = 'active'
         AND s.event_type = $2`,
      [req.projectId, type.trim()],
    );

    for (const row of endpointsResult.rows) {
      await client.query(
        `INSERT INTO deliveries (id, event_id, endpoint_id, status, attempt_count, next_attempt_at, updated_at)
         VALUES ($1, $2, $3, 'pending', 0, NOW(), NOW())`,
        [`dlv_${crypto.randomUUID()}`, eventId, row.id],
      );
    }

    await client.query("COMMIT");

    res.status(202).json({
      eventId,
      deliveriesCreated: endpointsResult.rows.length,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export const getEventById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const eventResult = await pool.query(
    "SELECT id, type, payload, idempotency_key, created_at FROM events WHERE id = $1 AND project_id = $2",
    [id, req.projectId],
  );

  if (eventResult.rows.length === 0) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  const deliveriesResult = await pool.query(
    `SELECT id, endpoint_id, status, attempt_count, next_attempt_at, created_at
     FROM deliveries
     WHERE event_id = $1
     ORDER BY created_at DESC`,
    [id],
  );

  res.status(200).json({
    event: eventResult.rows[0],
    deliveries: deliveriesResult.rows,
  });
});

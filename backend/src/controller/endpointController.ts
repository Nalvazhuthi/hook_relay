import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { encryptSecret } from "../utils/crypto.ts";

export const listEndpoints = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await pool.query(
      `SELECT e.id, e.url, e.status, e.rate_limit, e.concurrency_limit, e.created_at,
              COALESCE(array_agg(s.event_type) FILTER (WHERE s.event_type IS NOT NULL), '{}') AS subscriptions
       FROM endpoints e
       LEFT JOIN subscriptions s ON s.endpoint_id = e.id
       WHERE e.project_id = $1
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
      [req.projectId],
    );

    res.status(200).json({ endpoints: result.rows });
  },
);

export const createEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const { url, subscriptions = [] } = req.body || {};

    if (!url || typeof url !== "string" || !url.startsWith("https://")) {
      res.status(400).json({ message: "A valid https:// URL is required" });
      return;
    }

    const endpointId = crypto.randomUUID();
    const signingSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    const encryptedSecret = encryptSecret(signingSecret);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `INSERT INTO endpoints (id, project_id, url, encrypted_secret, status, updated_at)
         VALUES ($1, $2, $3, $4, 'active', NOW())`,
        [endpointId, req.projectId, url, encryptedSecret],
      );

      if (Array.isArray(subscriptions)) {
        for (const eventType of subscriptions) {
          if (typeof eventType === "string" && eventType.trim()) {
            await client.query(
              `INSERT INTO subscriptions (id, endpoint_id, event_type)
               VALUES ($1, $2, $3)
               ON CONFLICT (endpoint_id, event_type) DO NOTHING`,
              [crypto.randomUUID(), endpointId, eventType.trim()],
            );
          }
        }
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    res.status(201).json({
      endpoint: {
        id: endpointId,
        url,
        status: "active",
        subscriptions,
      },
      signingSecret,
    });
  },
);

export const updateEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const { url, status, subscriptions } = req.body || {};

    if (url !== undefined && (typeof url !== "string" || !url.startsWith("https://"))) {
      res.status(400).json({ message: "URL must start with https://" });
      return;
    }

    if (status !== undefined && status !== "active" && status !== "disabled") {
      res.status(400).json({ message: "Status must be 'active' or 'disabled'" });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query(
        "SELECT id FROM endpoints WHERE id = $1 AND project_id = $2",
        [id, req.projectId],
      );

      if (existing.rows.length === 0) {
        await client.query("ROLLBACK");
        res.status(404).json({ message: "Endpoint not found" });
        return;
      }

      await client.query(
        `UPDATE endpoints
         SET url = COALESCE($1, url),
             status = COALESCE($2, status),
             updated_at = NOW()
         WHERE id = $3 AND project_id = $4`,
        [url ?? null, status ?? null, id, req.projectId],
      );

      if (Array.isArray(subscriptions)) {
        await client.query("DELETE FROM subscriptions WHERE endpoint_id = $1", [
          id,
        ]);
        for (const eventType of subscriptions) {
          if (typeof eventType === "string" && eventType.trim()) {
            await client.query(
              `INSERT INTO subscriptions (id, endpoint_id, event_type)
               VALUES ($1, $2, $3)`,
              [crypto.randomUUID(), id, eventType.trim()],
            );
          }
        }
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    res.status(200).json({ message: "Endpoint updated" });
  },
);

export const rotateEndpointSecret = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const newSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    const encryptedSecret = encryptSecret(newSecret);

    const result = await pool.query(
      `UPDATE endpoints
       SET encrypted_secret = $1, updated_at = NOW()
       WHERE id = $2 AND project_id = $3
       RETURNING id`,
      [encryptedSecret, id, req.projectId],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Endpoint not found" });
      return;
    }

    res.status(200).json({
      message: "Signing secret rotated",
      signingSecret: newSecret,
    });
  },
);

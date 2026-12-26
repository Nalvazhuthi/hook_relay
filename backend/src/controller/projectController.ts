import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";

export const listProjects = asyncHandler(async (req: Request, res: Response) => {
  const result = await pool.query(
    "SELECT id, name, slug, created_at FROM projects WHERE user_id = $1 ORDER BY created_at DESC",
    [req.user?.id],
  );
  res.status(200).json({ projects: result.rows });
});

export const createProject = asyncHandler(
  async (req: Request, res: Response) => {
    const { name, slug } = req.body || {};

    if (!name || typeof name !== "string" || !slug || typeof slug !== "string") {
      res.status(400).json({ message: "Both 'name' and 'slug' are required" });
      return;
    }

    const projectId = `prj_${crypto.randomUUID()}`;
    const result = await pool.query(
      `INSERT INTO projects (id, name, slug, user_id, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING id, name, slug, created_at`,
      [projectId, name.trim(), slug.trim().toLowerCase(), req.user?.id],
    );

    res.status(201).json({ project: result.rows[0] });
  },
);

export const createApiKey = asyncHandler(async (req: Request, res: Response) => {
  const { id: projectId } = req.params;
  const { name = "Default Key" } = req.body || {};

  const projectCheck = await pool.query(
    "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    [projectId, req.user?.id],
  );

  if (projectCheck.rows.length === 0) {
    res.status(404).json({ message: "Project not found" });
    return;
  }

  const rawKey = `hr_live_${crypto.randomBytes(24).toString("hex")}`;
  const hashedKey = crypto.createHash("sha256").update(rawKey).digest("hex");
  const prefix = rawKey.slice(0, 12);

  await pool.query(
    `INSERT INTO api_keys (id, project_id, name, hashed_key, prefix)
     VALUES ($1, $2, $3, $4, $5)`,
    [`key_${crypto.randomUUID()}`, projectId, name, hashedKey, prefix],
  );

  res.status(201).json({
    apiKey: rawKey,
    prefix,
    name,
  });
});

export const getProjectOverview = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;

    const projectCheck = await pool.query(
      "SELECT id, name, slug FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );

    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    const [eventsCountRes, deliveryCountsRes, recentEventsRes, endpointHealthRes] =
      await Promise.all([
        pool.query(
          "SELECT COUNT(*)::int AS total FROM events WHERE project_id = $1",
          [projectId],
        ),
        pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE d.status = 'succeeded')::int AS delivered,
             COUNT(*) FILTER (WHERE d.status = 'dead')::int AS in_dlq,
             COUNT(*) FILTER (WHERE d.status = 'pending' AND d.attempt_count > 0)::int AS retrying,
             COUNT(*) FILTER (WHERE d.status IN ('dead', 'pending') AND d.attempt_count > 0)::int AS failed
           FROM deliveries d
           INNER JOIN events e ON e.id = d.event_id
           WHERE e.project_id = $1`,
          [projectId],
        ),
        pool.query(
          `SELECT e.id, e.type, e.created_at,
                  COALESCE(
                    (SELECT d.status::text FROM deliveries d WHERE d.event_id = e.id ORDER BY d.updated_at DESC LIMIT 1),
                    'pending'
                  ) AS status
           FROM events e
           WHERE e.project_id = $1
           ORDER BY e.created_at DESC
           LIMIT 5`,
          [projectId],
        ),
        pool.query(
          `SELECT ep.id, ep.url, ep.status,
                  COUNT(d.id)::int AS total_deliveries,
                  COUNT(d.id) FILTER (WHERE d.status = 'succeeded')::int AS succeeded_deliveries,
                  MAX(d.updated_at) AS last_delivery_at
           FROM endpoints ep
           LEFT JOIN deliveries d ON d.endpoint_id = ep.id
           WHERE ep.project_id = $1
           GROUP BY ep.id
           ORDER BY ep.created_at DESC`,
          [projectId],
        ),
      ]);

    const counts = deliveryCountsRes.rows[0];
    const totalDeliveries = counts.delivered + counts.in_dlq + counts.retrying;
    const successRate =
      totalDeliveries > 0
        ? Number(((counts.delivered / totalDeliveries) * 100).toFixed(1))
        : 100;

    res.status(200).json({
      project: projectCheck.rows[0],
      stats: {
        eventsReceived: eventsCountRes.rows[0].total,
        delivered: counts.delivered,
        failed: counts.failed,
        retrying: counts.retrying,
        inDlq: counts.in_dlq,
        successRate,
      },
      recentEvents: recentEventsRes.rows,
      endpointHealth: endpointHealthRes.rows,
    });
  },
);

export const listProjectEndpoints = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;

    const projectCheck = await pool.query(
      "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );
    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    const result = await pool.query(
      `SELECT e.id, e.url, e.status, e.created_at,
              COALESCE(array_agg(s.event_type) FILTER (WHERE s.event_type IS NOT NULL), '{}') AS subscriptions
       FROM endpoints e
       LEFT JOIN subscriptions s ON s.endpoint_id = e.id
       WHERE e.project_id = $1
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
      [projectId],
    );

    res.status(200).json({ endpoints: result.rows });
  },
);

export const listProjectEvents = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    const typeFilter = (req.query.type as string | undefined)?.trim();

    const projectCheck = await pool.query(
      "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );
    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    const result = await pool.query(
      `SELECT e.id, e.type, e.payload, e.created_at,
              COALESCE(
                (SELECT d.status::text FROM deliveries d WHERE d.event_id = e.id ORDER BY d.updated_at DESC LIMIT 1),
                'pending'
              ) AS status
       FROM events e
       WHERE e.project_id = $1
         AND ($2::text IS NULL OR e.type ILIKE '%' || $2 || '%')
       ORDER BY e.created_at DESC
       LIMIT 50`,
      [projectId, typeFilter || null],
    );

    res.status(200).json({ events: result.rows });
  },
);

export const listProjectDlq = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;

    const projectCheck = await pool.query(
      "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );
    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    const result = await pool.query(
      `SELECT d.id, d.event_id, d.endpoint_id, d.attempt_count, d.updated_at,
              e.type AS event_type,
              ep.url AS endpoint_url,
              (SELECT da.error FROM delivery_attempts da WHERE da.delivery_id = d.id ORDER BY da.created_at DESC LIMIT 1) AS last_error,
              (SELECT da.status_code FROM delivery_attempts da WHERE da.delivery_id = d.id ORDER BY da.created_at DESC LIMIT 1) AS last_status_code
       FROM deliveries d
       INNER JOIN events e ON e.id = d.event_id
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       WHERE e.project_id = $1 AND d.status = 'dead'
       ORDER BY d.updated_at DESC
       LIMIT 50`,
      [projectId],
    );

    res.status(200).json({ deliveries: result.rows });
  },
);

export const replayProjectDelivery = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId, deliveryId } = req.params;

    const result = await pool.query(
      `UPDATE deliveries d
       SET status = 'pending',
           attempt_count = 0,
           next_attempt_at = NOW(),
           lease_until = NULL,
           updated_at = NOW()
       FROM events e, projects p
       WHERE d.id = $1
         AND d.event_id = e.id
         AND e.project_id = p.id
         AND p.id = $2
         AND p.user_id = $3
       RETURNING d.id, d.status`,
      [deliveryId, projectId, req.user?.id],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Delivery not found" });
      return;
    }

    res.status(200).json({
      message: "Delivery queued for replay",
      delivery: result.rows[0],
    });
  },
);

export const listApiKeys = asyncHandler(async (req: Request, res: Response) => {
  const { id: projectId } = req.params;

  const projectCheck = await pool.query(
    "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    [projectId, req.user?.id],
  );
  if (projectCheck.rows.length === 0) {
    res.status(404).json({ message: "Project not found" });
    return;
  }

  const result = await pool.query(
    `SELECT id, name, prefix, revoked_at, created_at
     FROM api_keys
     WHERE project_id = $1
     ORDER BY created_at DESC`,
    [projectId],
  );

  res.status(200).json({ apiKeys: result.rows });
});

export const revokeApiKey = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId, keyId } = req.params;

    const result = await pool.query(
      `UPDATE api_keys k
       SET revoked_at = NOW()
       FROM projects p
       WHERE k.id = $1
         AND k.project_id = p.id
         AND p.id = $2
         AND p.user_id = $3
       RETURNING k.id, k.revoked_at`,
      [keyId, projectId, req.user?.id],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "API key not found" });
      return;
    }

    res.status(200).json({ message: "API key revoked", apiKey: result.rows[0] });
  },
);

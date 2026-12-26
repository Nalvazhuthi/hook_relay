import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { withTransaction } from "../config/transaction.ts";
import {
  DELIVERY_STATUS_SQL,
  EVENT_STATUS_SQL,
  FAILED_SQL,
  replayOrThrow,
} from "../deliveryStatus.ts";
import * as endpoints from "../services/endpoints.ts";
import { getEvent, listEvents, listFailedDeliveries } from "../services/events.ts";
import { ApiError, invalid, notFound } from "../utils/errors.ts";
import { parseCustomerId, parsePage, rejectUnknownFields } from "../utils/validation.ts";

/** Returns the project ID if it belongs to the signed-in user. Otherwise responds 404. */
export async function requireProject(req: Request): Promise<string> {
  const projectId = req.params.id as string;
  const result = await pool.query("SELECT 1 FROM projects WHERE id = $1 AND user_id = $2", [
    projectId,
    req.user?.id,
  ]);
  if (!result.rowCount) throw notFound("Workspace");
  return projectId;
}

function parseName(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw invalid("name", "Enter a name of up to 100 characters");
  }
  return value.trim();
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

export const listProjects = asyncHandler(async (req: Request, res: Response) => {
  const result = await pool.query(
    "SELECT id, name, slug, created_at FROM projects WHERE user_id = $1 ORDER BY created_at DESC",
    [req.user?.id],
  );
  res.status(200).json({ projects: result.rows });
});

export const createProject = asyncHandler(async (req: Request, res: Response) => {
  const name = parseName(req.body?.name);
  const requested = req.body?.slug;
  if (requested !== undefined && (typeof requested !== "string" || !slugify(requested))) {
    throw invalid("slug", "The slug needs at least one letter or number");
  }
  // Slugs are unique across all users, so generated ones get a random ending.
  const slug = requested
    ? slugify(requested)
    : `${slugify(name) || "workspace"}-${crypto.randomBytes(3).toString("hex")}`;

  const result = await pool.query(
    `INSERT INTO projects (id, name, slug, user_id, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (slug) DO NOTHING
     RETURNING id, name, slug, created_at`,
    [`prj_${crypto.randomUUID()}`, name, slug, req.user?.id],
  );
  if (!result.rows[0]) {
    throw new ApiError(409, "slug_taken", "This slug is already in use", { field: "slug" });
  }
  res.status(201).json({ project: result.rows[0] });
});

export const createApiKey = asyncHandler(async (req: Request, res: Response) => {
  const { id: projectId } = req.params;
  const { name = "Default Key" } = req.body || {};

  const projectCheck = await pool.query(
    "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    [projectId, req.user?.id],
  );

  if (projectCheck.rows.length === 0) {
    res.status(404).json({ message: "Workspace not found" });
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
    const range = (req.query.range as string) || "24h";
    const interval =
      range === "30d" ? "30 days" : range === "7d" ? "7 days" : "24 hours";
    const bucketUnit = range === "24h" ? "hour" : "day";

    const projectCheck = await pool.query(
      "SELECT id, name, slug FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );

    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Workspace not found" });
      return;
    }

    const [
      eventsCountRes,
      deliveryCountsRes,
      recentEventsRes,
      endpointHealthRes,
      volumeSeriesRes,
    ] = await Promise.all([
        pool.query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE NOT EXISTS (
                    SELECT 1 FROM deliveries d WHERE d.event_id = e.id
                  ))::int AS no_subscribers
           FROM events e WHERE e.project_id = $1 AND e.created_at >= NOW() - $2::interval`,
          [projectId, interval],
        ),
        pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE d.status = 'succeeded')::int AS delivered,
             COUNT(*) FILTER (WHERE d.status = 'dead' AND ep.deleted_at IS NULL)::int AS in_dlq,
             COUNT(*) FILTER (WHERE ${DELIVERY_STATUS_SQL} = 'retrying')::int AS retrying,
             COUNT(*) FILTER (WHERE ${DELIVERY_STATUS_SQL} = 'paused')::int AS paused,
             COUNT(*) FILTER (WHERE ${FAILED_SQL} AND ep.deleted_at IS NULL)::int AS failed
           FROM deliveries d
           INNER JOIN events e ON e.id = d.event_id
           INNER JOIN endpoints ep ON ep.id = d.endpoint_id
           WHERE e.project_id = $1 AND e.created_at >= NOW() - $2::interval`,
          [projectId, interval],
        ),
        pool.query(
          `SELECT e.id, e.type, e.created_at,
                  ${EVENT_STATUS_SQL} AS status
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
           WHERE ep.project_id = $1 AND ep.deleted_at IS NULL
           GROUP BY ep.id
           ORDER BY ep.created_at DESC`,
          [projectId],
        ),
        pool.query(
          `SELECT date_trunc($1, created_at) AS bucket, COUNT(*)::int AS count
           FROM events
           WHERE project_id = $2 AND created_at >= NOW() - $3::interval
           GROUP BY bucket
           ORDER BY bucket ASC`,
          [bucketUnit, projectId, interval],
        ),
      ]);

    const counts = deliveryCountsRes.rows[0];
    // Paused deliveries are waiting for the user, so they are neither successes nor failures.
    const totalDeliveries = counts.delivered + counts.in_dlq + counts.retrying;
    const successRate =
      totalDeliveries > 0
        ? Number(((counts.delivered / totalDeliveries) * 100).toFixed(1))
        : 100;

    res.status(200).json({
      project: projectCheck.rows[0],
      stats: {
        eventsReceived: eventsCountRes.rows[0].total,
        noSubscribers: eventsCountRes.rows[0].no_subscribers,
        delivered: counts.delivered,
        failed: counts.failed,
        retrying: counts.retrying,
        paused: counts.paused,
        inDlq: counts.in_dlq,
        successRate,
      },
      recentEvents: recentEventsRes.rows,
      endpointHealth: endpointHealthRes.rows,
      volumeSeries: volumeSeriesRes.rows,
    });
  },
);

export const listProjectEndpoints = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  const customerId = parseCustomerId(req.query.customerId);
  res.json(await endpoints.listEndpoints(projectId, parsePage(req.query), customerId));
});

export const listProjectEvents = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listEvents(await requireProject(req), parsePage(req.query), req.query));
});

export const listProjectDlq = asyncHandler(async (req: Request, res: Response) => {
  res.json(await listFailedDeliveries(await requireProject(req), parsePage(req.query), null));
});

export const replayProjectDelivery = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  const delivery = await replayOrThrow(pool, req.params.deliveryId as string, projectId);
  res.json({ message: "Delivery queued for replay", delivery });
});

export const replayProjectEndpointFailures = asyncHandler(
  async (req: Request, res: Response) => {
    const projectId = await requireProject(req);
    const endpointId = req.params.endpointId as string;
    res.json({
      replayed: await endpoints.replayFailed(projectId, endpointId, req.body ?? {}),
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
    res.status(404).json({ message: "Workspace not found" });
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

export const getProjectEventDetail = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getEvent(await requireProject(req), req.params.eventId as string));
});

export const getProjectEndpointDetail = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  const endpointId = req.params.endpointId as string;
  const endpoint = await endpoints.getEndpoint(projectId, endpointId);
  const [recent, failed] = await Promise.all([
    pool.query(
      `SELECT d.id, d.event_id, ev.type AS event_type, ${DELIVERY_STATUS_SQL} AS status, d.attempt_count, d.updated_at
       FROM deliveries d
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       INNER JOIN events ev ON ev.id = d.event_id
       WHERE d.endpoint_id = $1
       ORDER BY d.updated_at DESC
       LIMIT 20`,
      [endpointId],
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM deliveries d WHERE d.endpoint_id = $1 AND ${FAILED_SQL}`,
      [endpointId],
    ),
  ]);
  res.json({
    endpoint,
    deliveries: recent.rows,
    failedDeliveries: failed.rows[0].count,
  });
});

export const rotateProjectEndpointSecret = asyncHandler(
  async (req: Request, res: Response) => {
    const projectId = await requireProject(req);
    const signingSecret = await endpoints.rotateSecret(
      projectId,
      req.params.endpointId as string,
      req.body ?? {},
    );
    res.json({ message: "Signing secret rotated", signingSecret });
  },
);

export const sendProjectTestEvent = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  rejectUnknownFields(req.body ?? {}, ["endpointId"]);
  const endpointId = req.body?.endpointId;
  if (endpointId !== undefined) {
    if (typeof endpointId !== "string") {
      throw invalid("endpointId", "endpointId must be the ID of an endpoint");
    }
    const endpoint = await endpoints.getEndpoint(projectId, endpointId);
    if (endpoint.status !== "active") {
      throw new ApiError(
        409,
        "endpoint_disabled",
        "This endpoint is disabled. Enable it, then send a test event.",
      );
    }
  }
  const eventId = `evt_${crypto.randomUUID()}`;
  const payload = { test: true, timestamp: new Date().toISOString() };

  const deliveriesCreated = await withTransaction(async (client) => {
    await client.query(
      "INSERT INTO events (id, project_id, type, payload) VALUES ($1, $2, 'test.event', $3)",
      [eventId, projectId, JSON.stringify(payload)],
    );
    // Without a chosen endpoint, only those that asked for test events get one, and never
    // a customer's.
    const targets = await client.query(
      `SELECT e.id FROM endpoints e
       WHERE e.project_id = $1 AND e.status = 'active'
         AND CASE WHEN $2::text IS NOT NULL THEN e.id = $2
                  ELSE e.customer_id IS NULL AND EXISTS (
                    SELECT 1 FROM subscriptions s
                    WHERE s.endpoint_id = e.id AND s.event_type = 'test.event'
                  ) END`,
      [projectId, endpointId ?? null],
    );
    for (const { id } of targets.rows) {
      await client.query(
        `INSERT INTO deliveries (id, event_id, endpoint_id, updated_at)
         VALUES ($1, $2, $3, NOW())`,
        [`dlv_${crypto.randomUUID()}`, eventId, id],
      );
    }
    return targets.rows.length;
  });
  res.status(202).json({ eventId, deliveriesCreated });
});

export const createProjectEndpoint = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  res.status(201).json(await endpoints.createEndpoint(projectId, req.body ?? {}));
});

export const updateProjectEndpoint = asyncHandler(async (req: Request, res: Response) => {
  const projectId = await requireProject(req);
  const endpointId = req.params.endpointId as string;
  res.json({
    endpoint: await endpoints.updateEndpoint(projectId, endpointId, req.body ?? {}),
  });
});

export const deleteProjectEndpoint = asyncHandler(async (req: Request, res: Response) => {
  await endpoints.deleteEndpoint(await requireProject(req), req.params.endpointId as string);
  res.json({ message: "Endpoint deleted" });
});

export const updateProject = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const name = parseName(req.body?.name);

    const result = await pool.query(
      `UPDATE projects SET name = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id, name, slug, created_at`,
      [name, id, req.user?.id],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Workspace not found" });
      return;
    }

    res.status(200).json({ project: result.rows[0] });
  },
);

export const deleteProject = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;

    const result = await pool.query(
      "DELETE FROM projects WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, req.user?.id],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Workspace not found" });
      return;
    }

    res.status(200).json({ message: "Workspace deleted" });
  },
);

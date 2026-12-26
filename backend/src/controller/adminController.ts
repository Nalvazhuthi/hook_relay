import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { withTransaction } from "../config/transaction.ts";
import { HELD_UNTIL_ENABLED_SQL } from "../deliveryStatus.ts";
import { invalid, notFound } from "../utils/errors.ts";
import { rejectUnknownFields } from "../utils/validation.ts";

export const getAdminUsers = asyncHandler(
  async (req: Request, res: Response) => {
    const q = ((req.query.q as string) || "").trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const offset = (page - 1) * limit;

    const [statsRes, usersRes, countRes, healthRes] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM users) AS total_users,
           (SELECT COUNT(*)::int FROM projects) AS total_projects`,
      ),
      pool.query(
        `SELECT u.id, u.name, u.email, u.role, u.suspended_at, u.created_at,
                COUNT(p.id)::int AS project_count
         FROM users u
         LEFT JOIN projects p ON p.user_id = u.id
         WHERE ($1::text IS NULL
                OR u.name ILIKE '%' || $1 || '%'
                OR u.email ILIKE '%' || $1 || '%'
                OR u.id::text = $1)
         GROUP BY u.id
         ORDER BY u.created_at DESC
         LIMIT $2 OFFSET $3`,
        [q || null, limit, offset],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM users u
         WHERE ($1::text IS NULL
                OR u.name ILIKE '%' || $1 || '%'
                OR u.email ILIKE '%' || $1 || '%'
                OR u.id::text = $1)`,
        [q || null],
      ),
      // Waiting for more than a few seconds means that the worker is stopped or too slow.
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM events
            WHERE created_at >= NOW() - INTERVAL '24 hours') AS events,
           (SELECT COUNT(*)::int FROM deliveries
            WHERE status = 'succeeded' AND updated_at >= NOW() - INTERVAL '24 hours') AS delivered,
           (SELECT COUNT(*)::int FROM deliveries
            WHERE status = 'dead' AND updated_at >= NOW() - INTERVAL '24 hours') AS dead,
           (SELECT COUNT(*)::int FROM endpoints
            WHERE status = 'active' AND failing_since IS NOT NULL) AS failing_endpoints,
           due.count AS due, due.oldest_seconds
         FROM (
           SELECT COUNT(*)::int AS count,
                  COALESCE(EXTRACT(EPOCH FROM NOW() - MIN(d.next_attempt_at)), 0)::int AS oldest_seconds
           FROM deliveries d
           INNER JOIN endpoints ep ON ep.id = d.endpoint_id
           WHERE d.status = 'pending' AND d.next_attempt_at <= NOW() AND ep.status = 'active'
         ) due`,
      ),
    ]);
    const health = healthRes.rows[0];

    res.status(200).json({
      stats: {
        totalUsers: statsRes.rows[0].total_users,
        totalProjects: statsRes.rows[0].total_projects,
      },
      health: {
        events: health.events,
        delivered: health.delivered,
        dead: health.dead,
        failingEndpoints: health.failing_endpoints,
        due: health.due,
        oldestDueSeconds: health.oldest_seconds,
      },
      users: usersRes.rows,
      pagination: {
        page,
        limit,
        total: countRes.rows[0].total,
        totalPages: Math.max(1, Math.ceil(countRes.rows[0].total / limit)),
      },
    });
  },
);

export const getAdminUserDetail = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) {
      res.status(400).json({ message: "Invalid user ID" });
      return;
    }

    const userRes = await pool.query(
      "SELECT id, name, email, role, suspended_at, created_at FROM users WHERE id = $1",
      [userId],
    );
    if (userRes.rows.length === 0) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    const projectsRes = await pool.query(
      `SELECT p.id, p.name, p.slug, p.created_at,
              (SELECT COUNT(*)::int FROM events e WHERE e.project_id = p.id) AS events,
              (SELECT COUNT(*)::int FROM endpoints ep
               WHERE ep.project_id = p.id AND ep.status = 'active'
                 AND ep.failing_since IS NOT NULL) AS failing_endpoints
       FROM projects p WHERE p.user_id = $1 ORDER BY p.created_at DESC`,
      [userId],
    );

    res.status(200).json({
      user: userRes.rows[0],
      projects: projectsRes.rows,
    });
  },
);

/** Changes a user's role, or suspends them: no sign-in, API access or deliveries. */
export const updateAdminUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId)) throw invalid("id", "Invalid user ID");
  const body = req.body ?? {};
  rejectUnknownFields(body, ["role", "suspended"]);
  const { role, suspended } = body;
  if (role !== undefined && role !== "user" && role !== "admin") {
    throw invalid("role", "role must be 'user' or 'admin'");
  }
  if (suspended !== undefined && typeof suspended !== "boolean") {
    throw invalid("suspended", "suspended must be true or false");
  }
  // Otherwise the last admin could lock everyone out.
  if (userId === req.user?.id) throw invalid("id", "You can't change your own account here");

  const user = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE users
       SET role = COALESCE($2, role),
           suspended_at = CASE WHEN $3::boolean IS NULL THEN suspended_at
                               WHEN $3 THEN COALESCE(suspended_at, NOW()) END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, email, role, suspended_at, created_at`,
      [userId, role ?? null, suspended ?? null],
    );
    if (!rows[0]) throw notFound("User");
    if (suspended !== undefined) {
      // Waiting deliveries are held, then become due when the suspension ends.
      await client.query(
        `UPDATE deliveries d
         SET next_attempt_at = CASE WHEN $2 THEN ${HELD_UNTIL_ENABLED_SQL} ELSE NOW() END,
             updated_at = NOW()
         FROM endpoints ep, projects p
         WHERE ep.id = d.endpoint_id AND p.id = ep.project_id AND p.user_id = $1
           AND ep.status = 'active' AND d.status = 'pending'
           AND ($2 OR d.next_attempt_at = ${HELD_UNTIL_ENABLED_SQL})`,
        [userId, suspended],
      );
    }
    return rows[0];
  });
  res.status(200).json({ user });
});

export const deleteAdminUser = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) {
      res.status(400).json({ message: "Invalid user ID" });
      return;
    }

    if (userId === req.user?.id) {
      res.status(400).json({ message: "Cannot delete your own admin account" });
      return;
    }

    const deleted = await pool.query(
      "DELETE FROM users WHERE id = $1 RETURNING id",
      [userId],
    );
    if (deleted.rows.length === 0) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    res.status(200).json({ message: "User deleted" });
  },
);

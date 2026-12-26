import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import pool from "../config/db.ts";
import "../types/express.d.ts";

export const apiKeyAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  const rawKey =
    (authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null) ||
    (req.headers["x-api-key"] as string | undefined)?.trim();

  if (!rawKey) {
    res.status(401).json({ message: "Missing API key" });
    return;
  }

  const hashedKey = crypto.createHash("sha256").update(rawKey).digest("hex");

  const result = await pool.query(
    `SELECT k.project_id, u.suspended_at FROM api_keys k
     INNER JOIN projects p ON p.id = k.project_id
     INNER JOIN users u ON u.id = p.user_id
     WHERE k.hashed_key = $1 AND k.revoked_at IS NULL`,
    [hashedKey],
  );

  if (result.rows.length === 0) {
    res.status(401).json({ message: "Invalid or revoked API key" });
    return;
  }

  if (result.rows[0].suspended_at) {
    res.status(403).json({ code: "account_suspended", message: "This account is suspended" });
    return;
  }

  req.projectId = result.rows[0].project_id;
  next();
};

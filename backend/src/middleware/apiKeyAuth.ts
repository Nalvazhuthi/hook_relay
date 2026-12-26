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
    "SELECT project_id FROM api_keys WHERE hashed_key = $1 AND revoked_at IS NULL",
    [hashedKey],
  );

  if (result.rows.length === 0) {
    res.status(401).json({ message: "Invalid or revoked API key" });
    return;
  }

  req.projectId = result.rows[0].project_id;
  next();
};

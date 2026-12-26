import type { Request, Response, NextFunction } from "express";
import pool from "../config/db.ts";
import "../types/express.d.ts";

export const requireAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user?.id) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  const result = await pool.query("SELECT role FROM users WHERE id = $1", [
    req.user.id,
  ]);

  if (result.rows.length === 0 || result.rows[0].role !== "admin") {
    res.status(403).json({ message: "Forbidden: Admin access required" });
    return;
  }

  next();
};

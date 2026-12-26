import jwt from "jsonwebtoken";
import pool from "../config/db.ts";
import type { Request, Response, NextFunction } from "express";
import "../types/express.d.ts";

const protect = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not defined");
  }

  let userId: unknown;
  let version: unknown;
  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded !== "string") {
      userId = decoded.id;
      version = decoded.v;
    }
  } catch (err) {
    const message =
      err instanceof jwt.TokenExpiredError ? "Session expired" : "Invalid token";
    res.status(401).json({ message });
    return;
  }

  if (typeof userId !== "number") {
    res.status(401).json({ message: "Invalid token" });
    return;
  }

  const result = (
    await pool.query("SELECT * FROM users WHERE id=$1", [userId])
  ).rows[0];

  if (!result) {
    res.status(401).json({ message: "User not found" });
    return;
  }

  // A password reset raises the version, which ends every earlier session. Tokens from
  // before versions existed count as version 0.
  if ((version ?? 0) !== (result.token_version ?? 0)) {
    res.status(401).json({ message: "Session expired" });
    return;
  }

  if (result.suspended_at) {
    res.status(401).json({ code: "account_suspended", message: "This account is suspended" });
    return;
  }

  const { password: __, token_version: ___, ...user } = result;

  req.user = user;

  next();
};

export default protect;

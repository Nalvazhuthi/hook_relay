import jwt from "jsonwebtoken";
import pool from "../config/db.ts";
import type { Request, Response, NextFunction } from "express";
import "../types/express.d.ts";

const protect = async (req: Request, res: Response, next: NextFunction) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET is not defined");
    }
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string" || !("id" in decoded)) {
      res.status(401).json({ message: "Invalid token" });
      return;
    }

    if (!token) {
      throw new Error("Invalid User");
    }
    const result = (
      await pool.query("SELECT * FROM users WHERE id=$1", [decoded.id])
    ).rows[0];

    if (!result) {
      res.status(401).json({ message: "User not found" });
      return;
    }

    const { password: __, ...user } = result;

    req.user = user;

    next();
  }
};

export default protect;

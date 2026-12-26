import type { Request, Response, NextFunction } from "express";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 120;

const buckets = new Map<string, { count: number; resetAt: number }>();

export function apiRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.projectId || req.ip || "anonymous";
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    next();
    return;
  }

  if (entry.count >= MAX_REQUESTS) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    res.setHeader("Retry-After", String(retryAfter));
    res.status(429).json({
      message: "Rate limit exceeded. Please retry later.",
      retryAfter,
    });
    return;
  }

  entry.count += 1;
  next();
}

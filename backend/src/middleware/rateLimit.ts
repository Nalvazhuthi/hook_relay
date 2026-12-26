import type { NextFunction, Request, Response } from "express";
import pool from "../config/db.ts";
import { readPositiveInt } from "../queue.ts";

type Limit = { burst: number; perSecond: number };

const MINUTE = 60;
const HOUR = 60 * MINUTE;

const EVENT_LIMIT: Limit = {
  burst: readPositiveInt("EVENT_RATE_BURST", 500),
  perSecond: readPositiveInt("EVENT_RATE_PER_SECOND", 50),
};

/**
 * Token bucket stored in PostgreSQL, so several API servers share one count. Returns 0
 * if the request is allowed, otherwise the seconds to wait.
 */
export async function takeToken(key: string, limit: Limit): Promise<number> {
  const available = `LEAST($2::float8, r.tokens +
    EXTRACT(EPOCH FROM clock_timestamp() - r.updated_at)::float8 * $3::float8)`;
  const taken = await pool.query(
    `INSERT INTO rate_limits AS r (key, tokens, updated_at)
     VALUES ($1, $2::float8 - 1, clock_timestamp())
     ON CONFLICT (key) DO UPDATE
       SET tokens = ${available} - 1, updated_at = clock_timestamp()
       WHERE ${available} >= 1
     RETURNING tokens`,
    [key, limit.burst, limit.perSecond],
  );
  if (taken.rowCount) return 0;

  const wait = await pool.query(
    `SELECT (1 - ${available}) / $3::float8 AS seconds FROM rate_limits r WHERE key = $1`,
    [key, limit.burst, limit.perSecond],
  );
  return Math.max(1, Math.ceil(wait.rows[0]?.seconds ?? 1));
}

function rateLimit(rules: Array<{ key: (req: Request) => string; limit: Limit }>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    for (const { key, limit } of rules) {
      const retryAfter = await takeToken(key(req), limit);
      if (retryAfter > 0) {
        res.setHeader("Retry-After", String(retryAfter));
        res.status(429).json({
          message: "Too many requests. Please try again later.",
          retryAfter,
        });
        return;
      }
    }
    next();
  };
}

const emailOf = (req: Request) =>
  String(req.body?.email ?? "").trim().toLowerCase().slice(0, 255);

export const eventRateLimit = rateLimit([
  { key: (req) => `events:${req.projectId}`, limit: EVENT_LIMIT },
]);

// The per-address rule comes first, so one address can't lock many accounts.
export const loginRateLimit = rateLimit([
  { key: (req) => `login-ip:${req.ip}`, limit: { burst: 50, perSecond: 50 / (15 * MINUTE) } },
  {
    key: (req) => `login:${req.ip}:${emailOf(req)}`,
    limit: { burst: 10, perSecond: 10 / (15 * MINUTE) },
  },
]);

export const accountRateLimit = rateLimit([
  { key: (req) => `account-ip:${req.ip}`, limit: { burst: 20, perSecond: 20 / HOUR } },
]);

/** Also limits by address, so nobody can flood someone else's mailbox. */
export const resetRateLimit = rateLimit([
  { key: (req) => `account-ip:${req.ip}`, limit: { burst: 20, perSecond: 20 / HOUR } },
  { key: (req) => `reset:${emailOf(req)}`, limit: { burst: 5, perSecond: 5 / HOUR } },
]);

export const verificationRateLimit = rateLimit([
  { key: (req) => `verify:${req.user?.id}`, limit: { burst: 5, perSecond: 5 / HOUR } },
]);

/** For signed-in requests that check the password, so a stolen session can't guess it. */
export const passwordRateLimit = rateLimit([
  {
    key: (req) => `password:${req.user?.id}`,
    limit: { burst: 10, perSecond: 10 / (15 * MINUTE) },
  },
]);

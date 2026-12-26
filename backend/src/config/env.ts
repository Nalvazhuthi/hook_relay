import { readPositiveInt } from "../queue.ts";

const MIN_SECRET_LENGTH = 32;

/** Stops the process at startup, with a clear reason, rather than failing on first use. */
export function assertRequiredConfig(env: NodeJS.ProcessEnv = process.env) {
  const problems: string[] = [];
  if (!env.DATABASE_URL) problems.push("DATABASE_URL is missing");
  if (!env.JWT_SECRET) problems.push("JWT_SECRET is missing");
  if (!env.ENCRYPTION_KEY) {
    problems.push("ENCRYPTION_KEY is missing");
  } else if (env.ENCRYPTION_KEY.length < MIN_SECRET_LENGTH) {
    problems.push(`ENCRYPTION_KEY must be at least ${MIN_SECRET_LENGTH} characters`);
  } else if (env.ENCRYPTION_KEY === env.JWT_SECRET) {
    problems.push("ENCRYPTION_KEY must be different from JWT_SECRET");
  }
  if (problems.length > 0) {
    throw new Error(
      `Invalid configuration: ${problems.join("; ")}. See backend/.env.example.`,
    );
  }
}

export const RETENTION_DAYS = readPositiveInt("RETENTION_DAYS", 30);

export const appUrl = () =>
  (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");

export const publicApiUrl = () =>
  (process.env.PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

import net from "node:net";
import { invalid } from "./errors.ts";
import { hostnameForConnect, isBlockedIp } from "./ssrf.ts";

/** Fails on misspelled fields. Ignoring them could send an event to the wrong receivers. */
export function rejectUnknownFields(body: object, allowed: string[]) {
  const simplify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const name of Object.keys(body)) {
    if (allowed.includes(name)) continue;
    const meant = allowed.find((field) => simplify(field) === simplify(name));
    const shown = name.slice(0, 100);
    throw invalid(
      shown,
      meant
        ? `Unknown field "${shown}". Did you mean "${meant}"?`
        : `Unknown field "${shown}". Allowed fields: ${allowed.join(", ")}`,
    );
  }
}

export function parseEndpointUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw invalid("url", "An endpoint URL is required");
  }
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw invalid("url", "Enter a full URL, such as https://api.example.com/webhooks");
  }
  if (parsed.protocol !== "https:") {
    throw invalid("url", "The URL must start with https://");
  }
  if (parsed.username || parsed.password) {
    throw invalid("url", "The URL must not contain a username or password");
  }
  const hostname = hostnameForConnect(parsed).replace(/\.$/, "");
  // Names are checked again on every delivery, because DNS can change.
  if (
    (net.isIP(hostname) && isBlockedIp(hostname)) ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost")
  ) {
    throw invalid("url", "The URL must point to a public server");
  }
  if (!net.isIP(hostname) && !hostname.includes(".")) {
    throw invalid("url", "The URL needs a full domain name");
  }
  return value.trim();
}

export function parseSubscriptions(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw invalid("subscriptions", "Subscriptions must be a list of event types");
  }
  const types = value.map((item) => {
    if (typeof item !== "string" || !item.trim()) {
      throw invalid("subscriptions", "Each subscription must be an event type");
    }
    if (item.includes("*")) {
      throw invalid(
        "subscriptions",
        "Wildcards are not supported. List each event type, such as order.created",
      );
    }
    return item.trim();
  });
  // It would never receive an event.
  if (types.length === 0) {
    throw invalid(
      "subscriptions",
      "Add at least one event type, such as order.created. To pause an endpoint, disable it",
    );
  }
  return [...new Set(types)];
}

/** Returns null when no customer is given. */
export function parseCustomerId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !value.trim() || value.trim().length > 255) {
    throw invalid("customerId", "customerId must be text of up to 255 characters");
  }
  return value.trim();
}

export function parseTime(field: string, value: unknown): Date | null {
  if (value === undefined || value === null || value === "") return null;
  const date = typeof value === "string" ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) {
    throw invalid(field, `${field} must be an ISO 8601 time, such as 2026-01-31T09:00:00Z`);
  }
  return date;
}

export type Page = { limit: number; after: [time: string, id: string] | null };

export function parsePage(query: Record<string, unknown>): Page {
  const limit = query.limit === undefined ? 50 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw invalid("limit", "limit must be a whole number from 1 to 100");
  }
  if (query.cursor === undefined || query.cursor === "") return { limit, after: null };
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(String(query.cursor), "base64url").toString("utf8"),
    );
    if (
      Array.isArray(decoded) &&
      decoded.length === 2 &&
      /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?$/.test(decoded[0]) &&
      typeof decoded[1] === "string"
    ) {
      return { limit, after: [decoded[0], decoded[1]] };
    }
  } catch {
    // Reported below.
  }
  throw invalid("cursor", "cursor is not valid. Use nextCursor from the previous page");
}

/**
 * Turns `limit + 1` rows into a page. Each row needs a `sort_key`: the sort column as
 * text, so no precision is lost on the way through JavaScript.
 */
export function toPage<Row extends { id: string; sort_key: string }>(
  rows: Row[],
  limit: number,
) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor =
    rows.length > limit && last
      ? Buffer.from(JSON.stringify([last.sort_key, last.id])).toString("base64url")
      : null;
  return {
    items: items.map(({ sort_key: _, ...item }) => item),
    nextCursor,
  };
}

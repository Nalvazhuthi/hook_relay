import type { IncomingMessage } from "node:http";
import express, { type Express } from "express";

/** Keeps the text as received: parsing rounds large numbers, and signatures cover exact bytes. */
const keepRawBody = (
  req: IncomingMessage & { rawBody?: string },
  _res: unknown,
  buffer: Buffer,
  encoding: string,
) => {
  if (encoding === "utf-8") req.rawBody = buffer.toString("utf8").replace(/^\uFEFF/, "");
};

/**
 * Event routes accept larger bodies than the rest of the API. This limit is above the
 * documented 256 KB because it covers the whole raw request, including whitespace and
 * escaped characters; ingestEvent enforces the exact limit on the payload itself.
 */
const EVENT_BODY_LIMIT = "1mb";

export function useBodyParsers(app: Express) {
  // The first parser to read a body wins, so these must come before the default one.
  // The Test Inbox receives the same payloads that are sent as events.
  app.use(
    ["/v1/events", "/inbox"],
    express.json({ limit: EVENT_BODY_LIMIT, verify: keepRawBody }),
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
}

import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../utils/errors.ts";

const DEFAULT_CODES: Record<number, string> = {
  400: "invalid_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  410: "gone",
  413: "payload_too_large",
  429: "rate_limited",
};

/** Gives each request an ID, and makes every error body carry a code and that ID. */
export function requestContext(_req: Request, res: Response, next: NextFunction) {
  const requestId = `req_${crypto.randomUUID()}`;
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode < 400 || typeof body !== "object" || body === null) {
      return json(body);
    }
    const code = DEFAULT_CODES[res.statusCode] ?? "internal_error";
    return json({ code, ...body, requestId });
  };
  next();
}

export function routeNotFound(_req: Request, res: Response) {
  res.status(404).json({ message: "No such route" });
}

export function errorHandler(
  err: Error & { status?: number; type?: string },
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof ApiError) {
    const { status, code, message, field, details } = err;
    res.status(status).json({ ...details, code, message, ...(field ? { field } : {}) });
    return;
  }
  if (err.type === "entity.too.large") {
    res.status(413).json({ message: "The request body is too large" });
    return;
  }
  if (err.type === "entity.parse.failed") {
    res.status(400).json({ code: "invalid_json", message: "The request body is not valid JSON" });
    return;
  }
  if (err.status && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  // Never send internal details, such as database errors, to clients.
  console.error(`${res.locals.requestId ?? "request"} failed:`, err);
  res.status(500).json({ message: "Something went wrong on our side" });
}

import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { replayOrThrow } from "../deliveryStatus.ts";
import { listFailedDeliveries } from "../services/events.ts";
import { invalid } from "../utils/errors.ts";
import { parsePage } from "../utils/validation.ts";

export const listDeliveries = asyncHandler(async (req: Request, res: Response) => {
  // Only this list exists so far. Requiring it leaves room to add others later.
  if (req.query.status !== "dead") {
    throw invalid("status", "status must be 'dead', to list deliveries that ran out of retries");
  }
  const endpointId = typeof req.query.endpointId === "string" ? req.query.endpointId : null;
  res.json(await listFailedDeliveries(req.projectId!, parsePage(req.query), endpointId));
});

export const replayDelivery = asyncHandler(async (req: Request, res: Response) => {
  const delivery = await replayOrThrow(pool, req.params.id as string, req.projectId!);
  res.json({ message: "Delivery queued for replay", delivery });
});

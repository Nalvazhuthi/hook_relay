import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import * as endpoints from "../services/endpoints.ts";
import { parseCustomerId, parsePage } from "../utils/validation.ts";

const idOf = (req: Request) => req.params.id as string;

export const listEndpoints = asyncHandler(async (req: Request, res: Response) => {
  const customerId = parseCustomerId(req.query.customerId);
  res.json(await endpoints.listEndpoints(req.projectId!, parsePage(req.query), customerId));
});

export const getEndpoint = asyncHandler(async (req: Request, res: Response) => {
  res.json({ endpoint: await endpoints.getEndpoint(req.projectId!, idOf(req)) });
});

export const createEndpoint = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json(await endpoints.createEndpoint(req.projectId!, req.body ?? {}));
});

export const updateEndpoint = asyncHandler(async (req: Request, res: Response) => {
  const endpoint = await endpoints.updateEndpoint(req.projectId!, idOf(req), req.body ?? {});
  res.json({ message: "Endpoint updated", endpoint });
});

export const deleteEndpoint = asyncHandler(async (req: Request, res: Response) => {
  await endpoints.deleteEndpoint(req.projectId!, idOf(req));
  res.json({ message: "Endpoint deleted" });
});

export const rotateEndpointSecret = asyncHandler(async (req: Request, res: Response) => {
  const signingSecret = await endpoints.rotateSecret(req.projectId!, idOf(req), req.body ?? {});
  res.json({ message: "Signing secret rotated", signingSecret });
});

export const replayEndpointFailures = asyncHandler(async (req: Request, res: Response) => {
  const replayed = await endpoints.replayFailed(req.projectId!, idOf(req), req.body ?? {});
  res.json({ replayed });
});

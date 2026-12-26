import { Router } from "express";
import protect from "../middleware/authMiddleware.ts";
import {
  createApiKey,
  createProject,
  getProjectOverview,
  listApiKeys,
  listProjectDlq,
  listProjectEndpoints,
  listProjectEvents,
  listProjects,
  replayProjectDelivery,
  revokeApiKey,
} from "../controller/projectController.ts";

const router = Router();

router.use(protect);
router.get("/", listProjects);
router.post("/", createProject);
router.get("/:id/overview", getProjectOverview);
router.get("/:id/endpoints", listProjectEndpoints);
router.get("/:id/events", listProjectEvents);
router.get("/:id/dlq", listProjectDlq);
router.post("/:id/dlq/:deliveryId/replay", replayProjectDelivery);
router.get("/:id/keys", listApiKeys);
router.post("/:id/keys", createApiKey);
router.delete("/:id/keys/:keyId", revokeApiKey);

export default router;

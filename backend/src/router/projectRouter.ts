import { Router } from "express";
import protect from "../middleware/authMiddleware.ts";
import {
  createTestInbox,
  deleteTestInbox,
  listInboxRequests,
  listTestInboxes,
} from "../controller/inboxController.ts";
import {
  createApiKey,
  createProject,
  createProjectEndpoint,
  deleteProject,
  deleteProjectEndpoint,
  getProjectEndpointDetail,
  getProjectEventDetail,
  getProjectOverview,
  listApiKeys,
  listProjectDlq,
  listProjectEndpoints,
  listProjectEvents,
  listProjects,
  replayProjectDelivery,
  replayProjectEndpointFailures,
  revokeApiKey,
  rotateProjectEndpointSecret,
  sendProjectTestEvent,
  updateProject,
  updateProjectEndpoint,
} from "../controller/projectController.ts";

const router = Router();

router.use(protect);
router.get("/", listProjects);
router.post("/", createProject);
router.patch("/:id", updateProject);
router.delete("/:id", deleteProject);
router.get("/:id/overview", getProjectOverview);
router.post("/:id/test-event", sendProjectTestEvent);
router.get("/:id/endpoints", listProjectEndpoints);
router.post("/:id/endpoints", createProjectEndpoint);
router.patch("/:id/endpoints/:endpointId", updateProjectEndpoint);
router.get("/:id/endpoints/:endpointId", getProjectEndpointDetail);
router.delete("/:id/endpoints/:endpointId", deleteProjectEndpoint);
router.post("/:id/endpoints/:endpointId/replay", replayProjectEndpointFailures);
router.post("/:id/endpoints/:endpointId/rotate-secret", rotateProjectEndpointSecret);
router.get("/:id/events", listProjectEvents);
router.get("/:id/events/:eventId", getProjectEventDetail);
router.get("/:id/dlq", listProjectDlq);
router.post("/:id/dlq/:deliveryId/replay", replayProjectDelivery);
router.get("/:id/inboxes", listTestInboxes);
router.post("/:id/inboxes", createTestInbox);
router.delete("/:id/inboxes/:inboxId", deleteTestInbox);
router.get("/:id/inboxes/:inboxId/requests", listInboxRequests);
router.get("/:id/keys", listApiKeys);
router.post("/:id/keys", createApiKey);
router.delete("/:id/keys/:keyId", revokeApiKey);

export default router;

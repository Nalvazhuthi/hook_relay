import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listEndpoints,
  replayEndpointFailures,
  rotateEndpointSecret,
  updateEndpoint,
} from "../controller/endpointController.ts";

const router = Router();

router.use(apiKeyAuth);
router.get("/", listEndpoints);
router.post("/", createEndpoint);
router.get("/:id", getEndpoint);
router.patch("/:id", updateEndpoint);
router.delete("/:id", deleteEndpoint);
router.post("/:id/replay", replayEndpointFailures);
router.post("/:id/rotate-secret", rotateEndpointSecret);

export default router;

import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import {
  createEndpoint,
  listEndpoints,
  rotateEndpointSecret,
  updateEndpoint,
} from "../controller/endpointController.ts";

const router = Router();

router.use(apiKeyAuth);
router.get("/", listEndpoints);
router.post("/", createEndpoint);
router.patch("/:id", updateEndpoint);
router.post("/:id/rotate-secret", rotateEndpointSecret);

export default router;

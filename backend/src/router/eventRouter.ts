import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import { apiRateLimit } from "../middleware/rateLimit.ts";
import { getEventById, ingestEvent } from "../controller/eventController.ts";

const router = Router();

router.use(apiKeyAuth);
router.post("/", apiRateLimit, ingestEvent);
router.get("/:id", getEventById);

export default router;

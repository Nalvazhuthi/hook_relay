import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import { eventRateLimit } from "../middleware/rateLimit.ts";
import { getEventById, ingestEvent, listEvents } from "../controller/eventController.ts";

const router = Router();

router.use(apiKeyAuth);
router.get("/", listEvents);
router.post("/", eventRateLimit, ingestEvent);
router.get("/:id", getEventById);

export default router;

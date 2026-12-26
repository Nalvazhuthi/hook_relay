import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import { listDeliveries, replayDelivery } from "../controller/deliveryController.ts";

const router = Router();

router.use(apiKeyAuth);
router.get("/", listDeliveries);
router.post("/:id/replay", replayDelivery);

export default router;

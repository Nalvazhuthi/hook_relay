import { Router } from "express";
import { apiKeyAuth } from "../middleware/apiKeyAuth.ts";
import { replayDelivery } from "../controller/deliveryController.ts";

const router = Router();

router.use(apiKeyAuth);
router.post("/:id/replay", replayDelivery);

export default router;

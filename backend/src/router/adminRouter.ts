import { Router } from "express";
import protect from "../middleware/authMiddleware.ts";
import { requireAdmin } from "../middleware/adminMiddleware.ts";
import {
  deleteAdminUser,
  getAdminUserDetail,
  getAdminUsers,
  updateAdminUser,
} from "../controller/adminController.ts";

const router = Router();

router.use(protect, requireAdmin);

router.get("/users", getAdminUsers);
router.get("/users/:id", getAdminUserDetail);
router.patch("/users/:id", updateAdminUser);
router.delete("/users/:id", deleteAdminUser);

export default router;

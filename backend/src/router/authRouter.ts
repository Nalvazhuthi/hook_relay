import express from "express";
import {
  loginUser,
  registerUser,
  getMe,
} from "../controller/authController.ts";
import protect from "../middleware/authMiddleware.ts";
import { apiRateLimit } from "../middleware/rateLimit.ts";

const router = express.Router();

router.route("/login").post(apiRateLimit, loginUser);

router.route("/register").post(apiRateLimit, registerUser);

router.route("/getme").get(protect, getMe);

export default router;

import express from "express";
import {
  loginUser,
  registerUser,
  getMe,
  confirmEmail,
  deleteMe,
  forgotPassword,
  resendVerification,
  setNewPassword,
  updateEmail,
  updateMe,
  updatePassword,
} from "../controller/authController.ts";
import protect from "../middleware/authMiddleware.ts";
import {
  accountRateLimit,
  loginRateLimit,
  passwordRateLimit,
  resetRateLimit,
  verificationRateLimit,
} from "../middleware/rateLimit.ts";

const router = express.Router();

router.route("/login").post(loginRateLimit, loginUser);

router.route("/register").post(accountRateLimit, registerUser);

router.route("/getme").get(protect, getMe);

router.patch("/me", protect, updateMe);
router.post("/change-email", protect, passwordRateLimit, updateEmail);
router.post("/change-password", protect, passwordRateLimit, updatePassword);
router.delete("/me", protect, passwordRateLimit, deleteMe);

router.post("/forgot-password", resetRateLimit, forgotPassword);
router.post("/reset-password", accountRateLimit, setNewPassword);
router.post("/verify-email", accountRateLimit, confirmEmail);
router.post(
  "/resend-verification",
  protect,
  verificationRateLimit,
  resendVerification,
);

export default router;

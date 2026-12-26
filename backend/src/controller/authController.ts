import asyncHandler from "express-async-handler";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import pool from "../config/db.ts";
import {
  changeEmail,
  changePassword,
  deleteAccount,
  emailInBackground,
  hashPassword,
  parseEmail,
  parseNewPassword,
  parseUserName,
  resetPassword,
  sendPasswordReset,
  sendVerificationEmail,
  verifyEmail,
} from "../services/accounts.ts";

import type { Request, Response } from "express";
import "../types/express.d.ts";

const loginUser = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body || {};

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    res.status(400).json({ message: "Field Missing" });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  const result = await pool.query("SELECT * FROM users WHERE email = $1", [
    normalizedEmail,
  ]);

  const user = result.rows[0];

  if (!user) {
    res.status(401).json({ message: "Invalid email or password" });
    return;
  }

  //Check Password
  const checkPassword = await bcrypt.compare(password, user.password);

  if (!checkPassword) {
    res.status(401).json({ message: "Invalid email or password" });
    return;
  }

  if (user.suspended_at) {
    res.status(403).json({ code: "account_suspended", message: "This account is suspended" });
    return;
  }

  const { password: _, token_version: tokenVersion, ...filteredUser } = user;

  res.status(200).json({
    success: true,
    message: "Login Successful",
    user: filteredUser,
    token: generateToken(user.id, tokenVersion),
  });
});

const registerUser = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body || {};

  const fullName = parseUserName(name);
  const normalizedEmail = parseEmail(email);
  parseNewPassword(password);

  // Check exist user
  const checkResult = await pool.query("SELECT * FROM users WHERE email = $1", [
    normalizedEmail,
  ]);

  if (checkResult.rows.length) {
    res.status(409).json({ message: "User Already Exists" });
    return;
  }

  // hash password
  const hashedPassword = await hashPassword(password);

  const result = await pool.query(
    "INSERT INTO users(name, email, password, updated_at) VALUES($1, $2, $3, NOW()) ON CONFLICT (email) DO NOTHING RETURNING id, name, email",
    [fullName, normalizedEmail, hashedPassword],
  );

  const user = result.rows[0];
  if (!user) {
    res.status(409).json({ message: "User Already Exists" });
    return;
  }
  emailInBackground(sendVerificationEmail(user));

  res.status(201).json({
    success: true,
    message: "Register Successful",
    user,
    token: generateToken(user.id, 0),
  });
});

const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;

  res.status(200).json({ message: "Got You",user });
});

const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await pool.query(
    "UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, email",
    [parseUserName(req.body?.name), req.user!.id],
  );
  res.status(200).json({ user: rows[0] });
});

const updateEmail = asyncHandler(async (req: Request, res: Response) => {
  await changeEmail(req.user!, req.body?.email, req.body?.password);
  res.status(200).json({ message: "Email address changed. We've sent a link to confirm it." });
});

const updatePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const version = await changePassword(req.user!.id, currentPassword, newPassword);
  res.status(200).json({
    message: "Password changed. Other devices are signed out.",
    token: generateToken(req.user!.id, version),
  });
});

const deleteMe = asyncHandler(async (req: Request, res: Response) => {
  await deleteAccount(req.user!.id, req.body?.password);
  res.status(200).json({ message: "Account deleted" });
});

const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  emailInBackground(sendPasswordReset(parseEmail(req.body?.email)));
  res.status(202).json({
    message: "If that address has an account, we've sent it a link to reset the password.",
  });
});

const setNewPassword = asyncHandler(async (req: Request, res: Response) => {
  await resetPassword(req.body?.token, req.body?.password);
  res.status(200).json({ message: "Password changed. Sign in with your new password." });
});

const confirmEmail = asyncHandler(async (req: Request, res: Response) => {
  await verifyEmail(req.body?.token);
  res.status(200).json({ message: "Email address confirmed" });
});

const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  if (!user.email_verified_at) emailInBackground(sendVerificationEmail(user));
  res.status(202).json({ message: "Verification email sent" });
});

const generateToken = (id: number, version: number) => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not defined");
  }

  return jwt.sign({ id, v: version }, secret, { expiresIn: "1d" });
};

export {
  loginUser,
  registerUser,
  getMe,
  updateMe,
  updateEmail,
  updatePassword,
  deleteMe,
  forgotPassword,
  setNewPassword,
  confirmEmail,
  resendVerification,
};

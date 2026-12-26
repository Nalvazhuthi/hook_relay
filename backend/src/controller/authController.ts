import asyncHandler from "express-async-handler";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import pool from "../config/db.ts";

import type { Request, Response } from "express";
import "../types/express.d.ts";

const loginUser = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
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

  const { password: _, ...filteredUser } = user;

  res.status(200).json({
    success: true,
    message: "Login Successful",
    user: filteredUser,
    token: generateToken(user.id),
  });
});

const registerUser = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body || {};
  console.log(name, email, password);

  if (!name || !email || !password) {
    res.status(400).json({ message: "Field Missing" });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check exist user
  const checkResult = await pool.query("SELECT * FROM users WHERE email = $1", [
    normalizedEmail,
  ]);

  if (checkResult.rows.length) {
    res.status(409).json({ message: "User Already Exists" });
    return;
  }

  // hash password
  const hashedPassword = await bcrypt.hash(password, 12);

  const result = await pool.query(
    "INSERT INTO users(name, email, password, updated_at) VALUES($1, $2, $3, NOW()) RETURNING id, name, email",
    [name, normalizedEmail, hashedPassword],
  );

  const user = result.rows[0];

  res.status(201).json({
    success: true,
    message: "Register Successful",
    user,
  });
});

const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;

  res.status(200).json({ message: "Got You",user });
});

const generateToken = (id: number) => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not defined");
  }

  return jwt.sign({ id }, secret, { expiresIn: "1d" });
};

export { loginUser, registerUser, getMe };

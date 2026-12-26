import crypto from "node:crypto";
import bcrypt from "bcrypt";
import pool from "../config/db.ts";
import { appUrl } from "../config/env.ts";
import { ApiError, invalid } from "../utils/errors.ts";
import { sendEmail } from "./mailer.ts";

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores everything after this

type Purpose = "reset_password" | "verify_email";
const LIFETIME_MINUTES: Record<Purpose, number> = {
  reset_password: 60,
  verify_email: 24 * 60,
};

export function parseEmail(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) || email.length > 254) {
    throw invalid("email", "Enter a valid email address");
  }
  return email;
}

export function parseNewPassword(value: unknown, field = "password"): string {
  if (typeof value !== "string" || value.length < MIN_PASSWORD_LENGTH) {
    throw invalid(field, `Use a password of at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (Buffer.byteLength(value, "utf8") > MAX_PASSWORD_BYTES) {
    throw invalid(field, `Use a password of at most ${MAX_PASSWORD_BYTES} bytes`);
  }
  return value;
}

export function parseUserName(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw invalid("name", "Enter your name, using up to 100 characters");
  }
  return value.trim();
}

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

// Only a hash is stored, so reading the database doesn't reveal usable links.
const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

async function createToken(userId: number, purpose: Purpose): Promise<string> {
  const token = crypto.randomBytes(32).toString("base64url");
  await pool.query("DELETE FROM user_tokens WHERE user_id = $1 AND purpose = $2", [
    userId,
    purpose,
  ]);
  await pool.query(
    `INSERT INTO user_tokens (id, user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + make_interval(mins => $5))`,
    [crypto.randomUUID(), userId, purpose, hashToken(token), LIFETIME_MINUTES[purpose]],
  );
  return token;
}

const badLink = () =>
  new ApiError(400, "invalid_token", "This link is invalid or has expired. Request a new one.");

// The token goes after "#", which browsers never send to servers, so it stays out of logs.
export async function sendVerificationEmail(user: { id: number; email: string }) {
  const token = await createToken(user.id, "verify_email");
  await sendEmail({
    to: user.email,
    subject: "Confirm your email address for HookRelay",
    text: `Confirm this address so HookRelay can reach you about failing endpoints:

${appUrl()}/verify-email#token=${token}

The link works for 24 hours. If you didn't create a HookRelay account, ignore this email.
`,
  });
}

export async function sendPasswordReset(email: string) {
  const { rows } = await pool.query("SELECT id, email FROM users WHERE email = $1", [email]);
  if (!rows[0]) return;
  const token = await createToken(rows[0].id, "reset_password");
  await sendEmail({
    to: rows[0].email,
    subject: "Reset your HookRelay password",
    text: `Choose a new password here:

${appUrl()}/reset-password#token=${token}

The link works once, for 60 minutes. If you didn't ask for this, ignore this email: your password has not changed.
`,
  });
}

export async function resetPassword(token: unknown, password: unknown) {
  if (typeof token !== "string" || !token) throw badLink();
  const hashed = await hashPassword(parseNewPassword(password));
  // One statement, so a link can't be used twice. Raising token_version ends every
  // session, and receiving the email proves the address.
  const result = await pool.query(
    `WITH used AS (
       DELETE FROM user_tokens
       WHERE token_hash = $1 AND purpose = 'reset_password' AND expires_at > NOW()
       RETURNING user_id
     )
     UPDATE users u
     SET password = $2, token_version = token_version + 1,
         email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
     FROM used WHERE u.id = used.user_id
     RETURNING u.id`,
    [hashToken(token), hashed],
  );
  if (!result.rowCount) throw badLink();
}

export async function verifyEmail(token: unknown) {
  if (typeof token !== "string" || !token) throw badLink();
  const result = await pool.query(
    `WITH used AS (
       DELETE FROM user_tokens
       WHERE token_hash = $1 AND purpose = 'verify_email' AND expires_at > NOW()
       RETURNING user_id
     )
     UPDATE users u
     SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
     FROM used WHERE u.id = used.user_id
     RETURNING u.id`,
    [hashToken(token)],
  );
  if (!result.rowCount) throw badLink();
}

/** Asks for the password again, so an unlocked computer isn't enough to take an account over. */
async function requirePassword(userId: number, password: unknown, field: string) {
  const { rows } = await pool.query("SELECT password FROM users WHERE id = $1", [userId]);
  if (
    typeof password !== "string" ||
    !rows[0] ||
    !(await bcrypt.compare(password, rows[0].password))
  ) {
    throw invalid(field, "This isn't your current password");
  }
}

/** Ends every other session. Returns the version for a new session token. */
export async function changePassword(userId: number, current: unknown, next: unknown) {
  const password = parseNewPassword(next, "newPassword");
  await requirePassword(userId, current, "currentPassword");
  const { rows } = await pool.query(
    `WITH unused AS (DELETE FROM user_tokens WHERE user_id = $1 AND purpose = 'reset_password')
     UPDATE users SET password = $2, token_version = token_version + 1, updated_at = NOW()
     WHERE id = $1 RETURNING token_version`,
    [userId, await hashPassword(password)],
  );
  return rows[0].token_version as number;
}

/** The new address has to be confirmed again. The old one is told, in case of a takeover. */
export async function changeEmail(
  user: { id: number; email: string },
  newEmail: unknown,
  password: unknown,
) {
  const email = parseEmail(newEmail);
  await requirePassword(user.id, password, "password");
  if (email === user.email) return;
  try {
    // Links sent to the old address must not confirm the new one or reset the password.
    await pool.query(
      `WITH unused AS (DELETE FROM user_tokens WHERE user_id = $1)
       UPDATE users SET email = $2, email_verified_at = NULL, updated_at = NOW() WHERE id = $1`,
      [user.id, email],
    );
  } catch (err) {
    if ((err as { code?: string }).code !== "23505") throw err;
    throw new ApiError(409, "conflict", "Another account uses this address", { field: "email" });
  }
  emailInBackground(sendVerificationEmail({ id: user.id, email }));
  emailInBackground(
    sendEmail({
      to: user.email,
      subject: "Your HookRelay email address was changed",
      text: `Your HookRelay account now uses ${email} instead of this address.

If this wasn't you, contact whoever runs this HookRelay server.
`,
    }),
  );
}

/** Workspaces, keys, endpoints and events go with the account. */
export async function deleteAccount(userId: number, password: unknown) {
  await requirePassword(userId, password, "password");
  await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

/**
 * Replying first keeps a slow mail server from slowing the request, and hides from
 * strangers whether an address has an account.
 */
export function emailInBackground(sending: Promise<void>) {
  sending.catch((err) => console.error("Could not send an account email:", err));
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AuthCard, {
  authButton,
  authError,
  authInput,
  authNotice,
} from "@/components/features/AuthCard";
import { getErrorMessage } from "@/lib/errors";
import { takeLinkToken } from "@/lib/linkToken";
import { clearToken } from "@/lib/session";
import { resetPassword } from "@/services/authServices";

export default function ResetPasswordPage() {
  const token = useRef<string | null>(null);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    token.current ??= takeLinkToken();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await resetPassword(token.current ?? "", password);
      // The reset ended every session, including any in this browser.
      clearToken();
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't change your password. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthCard title="Choose a new password">
      {done ? (
        <p role="status" className={authNotice}>
          Your password has changed and you&apos;ve been signed out everywhere. Sign in
          with your new password.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <label className="block text-xs font-medium text-zinc-300">
            New password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={authInput}
            />
            <span className="mt-1.5 block font-normal text-zinc-500">
              At least 8 characters
            </span>
          </label>
          {error && (
            <p role="alert" className={authError}>
              {error}{" "}
              <Link href="/forgot-password" className="underline">
                Get a new link
              </Link>
            </p>
          )}
          <button type="submit" disabled={saving} className={authButton}>
            {saving ? "Saving..." : "Change password"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}

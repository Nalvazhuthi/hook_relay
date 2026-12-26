"use client";

import { useState } from "react";
import AuthCard, {
  authButton,
  authError,
  authInput,
  authNotice,
} from "@/components/features/AuthCard";
import { getErrorMessage } from "@/lib/errors";
import { requestPasswordReset } from "@/services/authServices";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    setNotice("");
    try {
      const { message } = await requestPasswordReset(email);
      setNotice(message);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't send the link. Please try again."));
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCard
      title="Reset your password"
      description="We'll email you a link to choose a new one."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <label className="block text-xs font-medium text-zinc-300">
          Email address
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={authInput}
          />
        </label>
        {error && <p role="alert" className={authError}>{error}</p>}
        {notice && <p role="status" className={authNotice}>{notice}</p>}
        <button type="submit" disabled={sending} className={authButton}>
          {sending ? "Sending..." : "Email me a link"}
        </button>
      </form>
    </AuthCard>
  );
}

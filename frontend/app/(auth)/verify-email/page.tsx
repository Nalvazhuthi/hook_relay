"use client";

import { useRef, useState } from "react";
import AuthCard, {
  authButton,
  authError,
  authNotice,
} from "@/components/features/AuthCard";
import { getErrorMessage } from "@/lib/errors";
import { takeLinkToken } from "@/lib/linkToken";
import { verifyEmail } from "@/services/authServices";

// Confirming takes a click, so mail scanners that open links don't use up the token.
export default function VerifyEmailPage() {
  const token = useRef<string | null>(null);
  const [state, setState] = useState<"ready" | "saving" | "done">("ready");
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    token.current ??= takeLinkToken();
    setState("saving");
    setError("");
    try {
      await verifyEmail(token.current);
      setState("done");
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't confirm your address. Please try again."));
      setState("ready");
    }
  };

  return (
    <AuthCard title="Confirm your email address">
      {state === "done" ? (
        <p role="status" className={authNotice}>
          Your email address is confirmed.
        </p>
      ) : (
        <div className="space-y-5">
          {error && (
            <p role="alert" className={authError}>
              {error} You can get a new link from Settings.
            </p>
          )}
          <button
            type="button"
            disabled={state === "saving"}
            onClick={handleConfirm}
            className={authButton}
          >
            {state === "saving" ? "Confirming..." : "Confirm email address"}
          </button>
        </div>
      )}
    </AuthCard>
  );
}

"use client";

import { useState } from "react";

type OneTimeSecretProps = {
  label: string;
  value: string;
  hint: string;
};

export default function OneTimeSecret({ label, value, hint }: OneTimeSecretProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-foreground">
        <strong>Copy this now.</strong> For your security, it won&apos;t be shown
        again.
      </div>
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        <div className="mt-1.5 flex items-center gap-2">
          <code className="flex-1 select-all break-all rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 font-mono text-xs text-foreground">
            {value}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition hover:bg-surface-muted"
          >
            {copyState === "copied" ? "Copied" : "Copy"}
          </button>
        </div>
        <p role="status" className="mt-1.5 text-xs text-muted">
          {copyState === "failed"
            ? "Couldn't copy automatically. Select the text and copy it."
            : hint}
        </p>
      </div>
    </div>
  );
}

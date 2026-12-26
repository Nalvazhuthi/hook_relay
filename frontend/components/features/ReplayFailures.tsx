"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import { replayEndpointFailures } from "@/services/projectServices";

type ReplayFailuresProps = {
  projectId: string;
  endpointId: string;
  failedCount: number;
  disabled: boolean;
  onReplayed: () => void;
};

const PERIODS = [
  { label: "Last hour", hours: 1 },
  { label: "Last 24 hours", hours: 24 },
  { label: "Last 7 days", hours: 7 * 24 },
  { label: "Last 30 days", hours: 30 * 24 },
];
const CUSTOM = "custom";

export default function ReplayFailures({
  projectId,
  endpointId,
  failedCount,
  disabled,
  onReplayed,
}: ReplayFailuresProps) {
  const [period, setPeriod] = useState("24");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleReplay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const range =
        period === CUSTOM
          ? {
              since: new Date(from).toISOString(),
              ...(to ? { until: new Date(to).toISOString() } : {}),
            }
          : { since: new Date(Date.now() - Number(period) * 3_600_000).toISOString() };
      const { replayed } = await replayEndpointFailures(projectId, endpointId, range);
      setMessage(
        replayed === 0
          ? "No failed deliveries in this period."
          : `${replayed} ${replayed === 1 ? "delivery" : "deliveries"} queued again.`,
      );
      onReplayed();
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't replay the deliveries. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (failedCount === 0 && !message) return null;

  const fieldClass =
    "rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary";

  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold text-foreground">
        Failed deliveries ({failedCount})
      </h2>
      <p className="mt-1 text-xs text-muted">
        {disabled
          ? "Enable this endpoint to replay its failed deliveries."
          : "Send failed deliveries again now, including those still waiting for their next retry, for events from the period you choose."}
      </p>
      {!disabled && (
        <form onSubmit={handleReplay} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            <span className="mb-1 block">Period</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className={fieldClass}>
              {PERIODS.map(({ label, hours }) => (
                <option key={hours} value={hours}>{label}</option>
              ))}
              <option value={CUSTOM}>Choose times</option>
            </select>
          </label>
          {period === CUSTOM && (
            <>
              <label className="text-xs text-muted">
                <span className="mb-1 block">From</span>
                <input type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} />
              </label>
              <label className="text-xs text-muted">
                <span className="mb-1 block">To (optional)</span>
                <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? "Replaying..." : "Replay failures"}
          </button>
        </form>
      )}
      {message && <p role="status" className="mt-3 text-xs text-foreground">{message}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-rose-500">{error}</p>}
    </section>
  );
}

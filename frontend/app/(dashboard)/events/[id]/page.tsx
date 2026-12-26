"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { RetryIcon } from "@/assets/svgExport";

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/events"
            className="text-xs font-medium text-primary hover:underline"
          >
            ← Back to Events
          </Link>
          <h1 className="mt-2 font-mono text-xl font-bold text-foreground">
            {id}
          </h1>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110"
        >
          <RetryIcon className="h-3.5 w-3.5" />
          <span>Replay Event</span>
        </button>
      </div>

      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Payload</h2>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
          {JSON.stringify({ id, note: "Event payload & delivery attempts" }, null, 2)}
        </pre>
      </div>
    </div>
  );
}

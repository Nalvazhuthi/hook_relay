"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { KeyIcon } from "@/assets/svgExport";

export default function EndpointDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/endpoints"
            className="text-xs font-medium text-primary hover:underline"
          >
            ← Back to Endpoints
          </Link>
          <h1 className="mt-2 font-mono text-xl font-bold text-foreground">
            {id}
          </h1>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-surface-muted"
        >
          <KeyIcon className="h-3.5 w-3.5 text-primary" />
          <span>Rotate Signing Secret</span>
        </button>
      </div>

      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Endpoint Configuration
        </h2>
        <p className="mt-2 text-xs text-muted">
          Manage signing secret rotation, delivery limits, and recent attempts
          for this endpoint.
        </p>
      </div>
    </div>
  );
}

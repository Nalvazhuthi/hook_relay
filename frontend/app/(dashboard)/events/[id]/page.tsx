"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { RetryIcon } from "@/assets/svgExport";
import ReplayBlocked from "@/components/ui/ReplayBlocked";
import StatusBadge from "@/components/ui/StatusBadge";
import { useProject } from "@/context/ProjectContext";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/errors";
import { formatJson } from "@/lib/json";
import {
  getProjectEventDetail,
  replayProjectDelivery,
} from "@/services/projectServices";

type Attempt = {
  id: string;
  status_code: number | null;
  duration_ms: number;
  error: string | null;
  response_body: string | null;
  created_at: string;
};

type Delivery = {
  id: string;
  endpoint_url: string;
  endpoint_status: "active" | "disabled" | "deleted";
  status: string;
  attempt_count: number;
  next_attempt_at: string | null;
  attempts: Attempt[];
};

type EventDetail = {
  id: string;
  type: string;
  payload_text: string;
  created_at: string;
};

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeProject, loading: projectLoading } = useProject();
  const projectId = activeProject?.id ?? null;
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  const [replayError, setReplayError] = useState<string | null>(null);

  useEffect(() => {
    if (projectLoading) return;
    let active = true;
    (async () => {
      try {
        if (!projectId) {
          if (active) setEvent(null);
          return;
        }
        const data = await getProjectEventDetail(projectId, id);
        if (active) {
          setEvent(data.event);
          setDeliveries(data.deliveries ?? []);
        }
      } catch {
        if (active) setEvent(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, projectId, projectLoading]);

  usePolling(
    async (isCurrent) => {
      if (!projectId || !event || replayingId) return;
      const data = await getProjectEventDetail(projectId, id);
      if (isCurrent()) setDeliveries(data.deliveries ?? []);
    },
    5000,
    `${projectId} ${id} ${replayingId}`,
  );

  const handleReplay = async (deliveryId: string) => {
    if (!projectId) return;
    setReplayingId(deliveryId);
    setReplayError(null);
    try {
      await replayProjectDelivery(projectId, deliveryId);
      const data = await getProjectEventDetail(projectId, id);
      setDeliveries(data.deliveries ?? []);
    } catch (err) {
      setReplayError(getErrorMessage(err, "Failed to replay delivery."));
    } finally {
      setReplayingId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-muted">Loading event...</div>
    );
  }

  if (!event) {
    return (
      <div className="p-8 text-center text-sm text-muted">
        Event not found
        {activeProject ? ` in ${activeProject.name}` : ""}.{" "}
        <Link href="/events" className="text-primary hover:underline">
          Back to Events
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href="/events"
          className="text-xs font-medium text-primary hover:underline"
        >
          ← Back to Events
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-mono text-xl font-bold text-foreground">
            {event.id}
          </h1>
          <span className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground">
            {event.type}
          </span>
        </div>
      </div>

      {/* Payload */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Payload</h2>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
          {formatJson(event.payload_text)}
        </pre>
      </div>

      {/* Deliveries & Attempts */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-foreground">
          Deliveries ({deliveries.length})
        </h2>
        {replayError && (
          <p role="alert" className="text-xs text-rose-500">
            {replayError}
          </p>
        )}
        {deliveries.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted">
            No subscribers. No endpoint was subscribed to{" "}
            <code className="font-mono">{event.type}</code> when this event
            arrived, so nothing was sent.
          </div>
        ) : (
          deliveries.map((dlv) => (
            <div
              key={dlv.id}
              className="rounded-xl border border-border bg-surface p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-foreground">
                    {dlv.endpoint_url}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    <StatusBadge status={dlv.status} />
                    <span>Attempts: {dlv.attempt_count}</span>
                    {dlv.status === "paused" && (
                      <span>Resumes when the endpoint is enabled</span>
                    )}
                    {dlv.status === "pending" &&
                      dlv.attempt_count > 0 &&
                      dlv.next_attempt_at && (
                        <span>
                          Next retry: {new Date(dlv.next_attempt_at).toLocaleString()}
                        </span>
                      )}
                  </div>
                </div>
                {dlv.endpoint_status === "deleted" ? (
                  <span className="text-xs text-muted">Endpoint deleted</span>
                ) : dlv.endpoint_status === "disabled" ? (
                  <ReplayBlocked />
                ) : (
                  <button
                    type="button"
                    disabled={replayingId === dlv.id}
                    onClick={() => handleReplay(dlv.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-50"
                  >
                    <RetryIcon className="h-3.5 w-3.5" />
                    <span>{replayingId === dlv.id ? "Replaying..." : "Replay"}</span>
                  </button>
                )}
              </div>

              {dlv.attempts.length > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  {dlv.attempts.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-lg bg-surface-muted/40 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-foreground">
                          {att.status_code ? `HTTP ${att.status_code}` : "No response"} ·{" "}
                          {att.duration_ms}ms
                        </span>
                        <span className={att.error ? "text-rose-500" : "text-emerald-500"}>
                          {att.error ?? "OK"}
                        </span>
                        <span className="text-muted">
                          {new Date(att.created_at).toLocaleString()}
                        </span>
                      </div>
                      {att.status_code !== null && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-muted hover:text-foreground">
                            Response from the receiver
                          </summary>
                          {att.response_body ? (
                            <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-surface p-3 font-mono text-foreground">
                              {att.response_body}
                            </pre>
                          ) : (
                            <p className="mt-2 text-muted">The reply was empty.</p>
                          )}
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { AlertTriangleIcon, RetryIcon } from "@/assets/svgExport";
import {
  listProjectDlq,
  listProjects,
  replayProjectDelivery,
} from "@/services/projectServices";

type DlqItem = {
  id: string;
  event_type: string;
  endpoint_url: string;
  attempt_count: number;
  last_error: string | null;
  last_status_code: number | null;
  updated_at: string;
};

export default function DlqPage() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<DlqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [replayingId, setReplayingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { projects } = await listProjects();
        if (!active || !projects?.length) return;
        const pid = projects[0].id;
        setProjectId(pid);
        const data = await listProjectDlq(pid);
        if (active) setDeliveries(data.deliveries ?? []);
      } catch {
        if (active) setDeliveries([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleReplay = async (deliveryId: string) => {
    if (!projectId) return;
    setReplayingId(deliveryId);
    try {
      await replayProjectDelivery(projectId, deliveryId);
      setDeliveries((prev) => prev.filter((item) => item.id !== deliveryId));
    } finally {
      setReplayingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Dead Letter Queue
        </h1>
        <p className="mt-1 text-sm text-muted">
          Failed deliveries that exhausted all retries — replay them after
          fixing your endpoint
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading dead letter queue...
          </div>
        ) : deliveries.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
              <AlertTriangleIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              Dead letter queue is empty
            </h2>
            <p className="mt-1 max-w-sm text-xs text-muted">
              No exhausted deliveries right now.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="px-5 py-3 font-medium">Event Type</th>
                  <th className="px-5 py-3 font-medium">Endpoint</th>
                  <th className="px-5 py-3 font-medium">Last Error</th>
                  <th className="px-5 py-3 font-medium">Attempts</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deliveries.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-muted/40">
                    <td className="px-5 py-3.5 font-medium text-foreground">
                      {item.event_type}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-muted">
                      {item.endpoint_url}
                    </td>
                    <td className="px-5 py-3.5 text-rose-500">
                      {item.last_error ||
                        (item.last_status_code
                          ? `HTTP ${item.last_status_code}`
                          : "Delivery failed")}
                    </td>
                    <td className="px-5 py-3.5 text-foreground">
                      {item.attempt_count}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={replayingId === item.id}
                        onClick={() => handleReplay(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-50"
                      >
                        <RetryIcon className="h-3.5 w-3.5" />
                        <span>
                          {replayingId === item.id ? "Replaying..." : "Replay"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { ZapIcon } from "@/assets/svgExport";
import { listProjectEvents, listProjects } from "@/services/projectServices";

type EventItem = {
  id: string;
  type: string;
  status: string;
  created_at: string;
};

const STATUS_STYLE: Record<string, { badge: string; dot: string }> = {
  succeeded: {
    badge: "bg-emerald-500/15 text-emerald-500",
    dot: "bg-emerald-500",
  },
  pending: {
    badge: "bg-sky-500/15 text-sky-500",
    dot: "bg-sky-500",
  },
  processing: {
    badge: "bg-amber-500/15 text-amber-500",
    dot: "bg-amber-500",
  },
  dead: {
    badge: "bg-rose-500/15 text-rose-500",
    dot: "bg-rose-500",
  },
};

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { projects } = await listProjects();
        if (!active || !projects?.length) return;
        const data = await listProjectEvents(projects[0].id, filter);
        if (active) setEvents(data.events ?? []);
      } catch {
        if (active) setEvents([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [filter]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Events
          </h1>
          <p className="mt-1 text-sm text-muted">
            Inspect ingested webhook events and delivery statuses
          </p>
        </div>

        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by event type..."
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-xs text-foreground placeholder-muted outline-none transition focus:border-primary sm:w-64"
        />
      </div>

      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading events...
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ZapIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              No events found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-muted">
              Send an event to <code className="font-mono">POST /v1/events</code>{" "}
              to see it appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="px-5 py-3 font-medium">Event ID</th>
                  <th className="px-5 py-3 font-medium">Event Type</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">
                    Received At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => {
                  const style = STATUS_STYLE[ev.status] ?? STATUS_STYLE.pending;
                  return (
                    <tr key={ev.id} className="hover:bg-surface-muted/40">
                      <td className="px-5 py-3.5 font-mono text-foreground">
                        {ev.id}
                      </td>
                      <td className="px-5 py-3.5 text-foreground">{ev.type}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                          />
                          {ev.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-muted">
                        {new Date(ev.created_at).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

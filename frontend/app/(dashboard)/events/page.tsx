"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ZapIcon } from "@/assets/svgExport";
import ErrorNotice from "@/components/ui/ErrorNotice";
import LoadMore from "@/components/ui/LoadMore";
import StatusBadge from "@/components/ui/StatusBadge";
import { useProject } from "@/context/ProjectContext";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/errors";
import { listProjectEvents } from "@/services/projectServices";

type EventItem = {
  id: string;
  type: string;
  status: string;
  customer_id: string | null;
  created_at: string;
};

export default function EventsPage() {
  const { activeProject } = useProject();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [rangeFilter, setRangeFilter] = useState("all");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!activeProject) {
        if (active) {
          setEvents([]);
          setNextCursor(null);
          setLoading(false);
        }
        return;
      }
      setError(null);
      try {
        const data = await listProjectEvents(activeProject.id, {
          q: filter,
          status: statusFilter,
          range: rangeFilter,
        });
        if (active) {
          setEvents(data.events);
          setNextCursor(data.nextCursor);
        }
      } catch (err) {
        if (active) {
          setEvents([]);
          setNextCursor(null);
          setError(getErrorMessage(err, "We couldn't load your events."));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeProject, filter, statusFilter, rangeFilter]);

  // Refreshes the first page and keeps older events that "Load more" added.
  usePolling(
    async (isCurrent) => {
      if (!activeProject || loadingMore) return;
      const data = await listProjectEvents(activeProject.id, {
        q: filter,
        status: statusFilter,
        range: rangeFilter,
      });
      if (!isCurrent()) return;
      const fresh: EventItem[] = data.events;
      const last = fresh.at(-1);
      const lastIndex = last ? events.findIndex((ev) => ev.id === last.id) : -1;
      const older = lastIndex === -1 ? [] : events.slice(lastIndex + 1);
      setEvents([...fresh, ...older]);
      if (older.length === 0) setNextCursor(data.nextCursor);
      setError(null);
    },
    5000,
    JSON.stringify([activeProject?.id, filter, statusFilter, rangeFilter, loadingMore, nextCursor]),
  );

  const handleLoadMore = async () => {
    if (!activeProject || !nextCursor) return;
    setLoadingMore(true);
    try {
      const data = await listProjectEvents(activeProject.id, {
        q: filter,
        status: statusFilter,
        range: rangeFilter,
        cursor: nextCursor,
      });
      setEvents((prev) => [...prev, ...data.events]);
      setNextCursor(data.nextCursor);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't load more events."));
    } finally {
      setLoadingMore(false);
    }
  };

  const filtered = filter.trim() !== "" || statusFilter !== "" || rangeFilter !== "all";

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

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search ID or event type..."
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-xs text-foreground placeholder-muted outline-none transition focus:border-primary sm:w-56"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
          >
            <option value="">All statuses</option>
            <option value="succeeded">Succeeded</option>
            <option value="pending">Pending</option>
            <option value="retrying">Retrying</option>
            <option value="processing">Processing</option>
            <option value="paused">Paused</option>
            <option value="dead">Dead</option>
            <option value="canceled">Canceled</option>
            <option value="no_subscribers">No subscribers</option>
          </select>
          <select
            value={rangeFilter}
            onChange={(e) => setRangeFilter(e.target.value)}
            aria-label="Filter by date range"
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
          >
            <option value="all">All time</option>
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </div>
      </div>

      <ErrorNotice message={error} />

      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading events...
          </div>
        ) : events.length === 0 && !error ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ZapIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              {filtered ? "No events match your filters" : "No events yet"}
            </h2>
            {filtered ? (
              <button
                type="button"
                onClick={() => {
                  setFilter("");
                  setStatusFilter("");
                  setRangeFilter("all");
                }}
                className="mt-2 text-xs font-medium text-primary hover:underline"
              >
                Clear filters
              </button>
            ) : (
              <p className="mt-1 max-w-sm text-xs text-muted">
                Send an event to <code className="font-mono">POST /v1/events</code>{" "}
                to see it appear here.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="hidden px-5 py-3 font-medium md:table-cell">Event ID</th>
                  <th className="px-5 py-3 font-medium">Event Type</th>
                  <th className="hidden px-5 py-3 font-medium md:table-cell">Customer</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">
                    Received At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-surface-muted/40">
                      <td className="hidden px-5 py-3.5 font-mono text-foreground md:table-cell">
                        <Link
                          href={`/events/${ev.id}`}
                          className="hover:underline"
                        >
                          {ev.id}
                        </Link>
                      </td>
                      <td className="break-all px-5 py-3.5 text-foreground">
                        <Link href={`/events/${ev.id}`} className="hover:underline">
                          {ev.type}
                        </Link>
                        {ev.customer_id && (
                          <span className="mt-0.5 block font-mono text-[11px] text-muted md:hidden">
                            {ev.customer_id}
                          </span>
                        )}
                      </td>
                      <td className="hidden px-5 py-3.5 font-mono text-muted md:table-cell">
                        {ev.customer_id ?? "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right text-muted">
                        {new Date(ev.created_at).toLocaleString()}
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <LoadMore
          visible={nextCursor !== null}
          loading={loadingMore}
          onClick={handleLoadMore}
        />
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { RetryIcon, ZapIcon } from "@/assets/svgExport";
import OnboardingDashboard from "@/components/features/OnboardingDashboard";
import CreateWorkspaceModal from "@/components/features/CreateWorkspaceModal";
import TestEventModal from "@/components/features/TestEventModal";
import ErrorNotice from "@/components/ui/ErrorNotice";
import StatusBadge from "@/components/ui/StatusBadge";
import { getProjectOverview } from "@/services/projectServices";
import { useProject } from "@/context/ProjectContext";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/errors";

const STATS = [
  {
    label: "Events Received",
    iconBg: "bg-primary/15 text-primary",
    icon: <ZapIcon className="h-4 w-4" />,
  },
  {
    label: "Delivered",
    iconBg: "bg-emerald-500/15 text-emerald-500",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
  },
  {
    label: "Retrying",
    iconBg: "bg-sky-500/15 text-sky-500",
    icon: <RetryIcon className="h-4 w-4" />,
  },
  {
    label: "Paused",
    iconBg: "bg-zinc-500/15 text-zinc-500",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 5v14" />
        <path d="M15 5v14" />
      </svg>
    ),
  },
  {
    label: "In DLQ",
    iconBg: "bg-amber-500/15 text-amber-500",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    ),
  },
];

const HEALTH_BAR_COLOR = (rate: number) =>
  rate >= 95 ? "bg-emerald-500" : rate >= 80 ? "bg-amber-500" : "bg-rose-500";

type OverviewData = {
  stats: {
    eventsReceived: number;
    delivered: number;
    noSubscribers: number;
    retrying: number;
    paused: number;
    inDlq: number;
    successRate: number;
  };
  recentEvents: Array<{
    id: string;
    type: string;
    status: string;
    created_at: string;
  }>;
  endpointHealth: Array<{
    id: string;
    url: string;
    total_deliveries: number;
    succeeded_deliveries: number;
    last_delivery_at: string | null;
  }>;
  volumeSeries: Array<{
    bucket: string;
    count: number;
  }>;
};

export default function OverviewPage() {
  const {
    activeProject,
    setActiveProject,
    loading: projectLoading,
    refreshProjects,
  } = useProject();
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [range, setRange] = useState<"24h" | "7d" | "30d">("24h");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);

  const welcome = useSearchParams().get("welcome") === "1";

  const loadDashboard = useCallback(async () => {
    if (!activeProject) {
      setOverview(null);
      setLoading(false);
      return;
    }
    try {
      const data = await getProjectOverview(activeProject.id, range);
      setOverview(data);
      setError(null);
    } catch (err) {
      setOverview(null);
      setError(getErrorMessage(err, "We couldn't load these numbers. Reload the page to try again."));
    } finally {
      setLoading(false);
    }
  }, [activeProject, range]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) {
        await loadDashboard();
      }
    })();
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  usePolling(
    async (isCurrent) => {
      if (!activeProject) return;
      const data = await getProjectOverview(activeProject.id, range);
      if (!isCurrent()) return;
      setOverview(data);
      setError(null);
    },
    5000,
    `${activeProject?.id} ${range}`,
  );

  if (projectLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-32 rounded-lg bg-surface-muted" />
            <div className="h-4 w-56 rounded bg-surface-muted" />
          </div>
          <div className="h-9 w-36 rounded-lg bg-surface-muted" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-border bg-surface p-4"
            />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="h-64 rounded-xl border border-border bg-surface lg:col-span-6" />
          <div className="h-64 rounded-xl border border-border bg-surface lg:col-span-6" />
        </div>
      </div>
    );
  }

  if (!activeProject) {
    return (
      <>
        <OnboardingDashboard welcome={welcome} onCreateWorkspace={() => setCreateOpen(true)} />
        <CreateWorkspaceModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={(project) => {
            setCreateOpen(false);
            setActiveProject(project);
            refreshProjects();
          }}
        />
      </>
    );
  }

  const stats = overview?.stats;
  const totalDeliveries = stats
    ? stats.delivered + stats.retrying + stats.paused + stats.inDlq
    : 0;
  // Paused deliveries are waiting for you, so they don't count for or against the rate.
  const successRate = totalDeliveries > (stats?.paused ?? 0) ? (stats?.successRate ?? 0) : null;
  const breakdown = [
    { label: "Delivered", count: stats?.delivered ?? 0, color: "bg-emerald-500" },
    { label: "Retrying", count: stats?.retrying ?? 0, color: "bg-sky-500" },
    { label: "Paused", count: stats?.paused ?? 0, color: "bg-zinc-500" },
    { label: "DLQ", count: stats?.inDlq ?? 0, color: "bg-amber-500" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Real-time view of your webhook infrastructure
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as "24h" | "7d" | "30d")}
            aria-label="Time range"
            className="rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground outline-none transition hover:bg-surface-muted"
          >
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <button
            type="button"
            onClick={() => setTestOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>Send Test Event</span>
          </button>
        </div>
      </div>

      <ErrorNotice message={error} />
      {testOpen && (
        <TestEventModal
          projectId={activeProject.id}
          onClose={() => setTestOpen(false)}
          onSent={loadDashboard}
        />
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            ...STATS[0],
            value: stats?.eventsReceived,
            note: stats?.noSubscribers ? `${stats.noSubscribers} had no subscribers` : null,
          },
          { ...STATS[1], value: stats?.delivered, note: null },
          { ...STATS[2], value: stats?.retrying, note: null },
          { ...STATS[3], value: stats?.paused, note: null },
          { ...STATS[4], value: stats?.inDlq, note: null },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-border bg-surface p-4"
          >
            <div className="flex items-center gap-3">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.iconBg}`}
              >
                {stat.icon}
              </span>
              <span className="text-xs font-medium text-muted">
                {stat.label}
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold tracking-tight text-foreground">
              {stat.value ?? "—"}
            </p>
            {stat.note && <p className="mt-1 text-[11px] text-amber-500">{stat.note}</p>}
          </div>
        ))}
      </div>

      {/* Middle Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Event Volume */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-foreground">Event Volume</h2>

          <div className="mt-6">
            {(overview?.volumeSeries ?? []).length === 0 ? (
              <div className="flex h-44 items-center justify-center text-xs text-muted">
                No event volume in this time range.
              </div>
            ) : (
              <div className="flex h-44 items-end gap-2 pt-4">
                {(() => {
                  const series = overview?.volumeSeries ?? [];
                  const max = Math.max(...series.map((s) => s.count), 1);
                  return series.map((item) => (
                    <div
                      key={item.bucket}
                      className="flex flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="text-[10px] font-medium text-muted">
                        {item.count}
                      </span>
                      <div
                        className="w-full max-w-10 rounded-t-md bg-primary transition-all"
                        style={{
                          height: `${Math.max(8, (item.count / max) * 120)}px`,
                        }}
                      />
                      <span className="truncate text-[10px] text-muted">
                        {range === "24h"
                          ? new Date(item.bucket).toLocaleTimeString([], {
                              hour: "numeric",
                            })
                          : new Date(item.bucket).toLocaleDateString([], {
                              month: "short",
                              day: "numeric",
                            })}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
        </div>

        {/* Delivery Success Rate */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-6">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery Success Rate
          </h2>
          <p className="mt-1 text-xs text-muted">
            Delivered, compared with retrying and in the Dead Letter Queue. Events without
            subscribers have no deliveries, so they aren&apos;t counted.
          </p>
          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="currentColor"
                  className="text-surface-muted"
                  strokeWidth="12"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#6c47ff"
                  strokeWidth="12"
                  strokeDasharray="301.6"
                  strokeDashoffset={301.6 * (1 - (successRate ?? 0) / 100)}
                />
              </svg>
              <div className="absolute text-center">
                <p className="text-xl font-bold text-foreground">
                  {successRate === null ? "—" : `${successRate}%`}
                </p>
                <p className="text-[11px] text-muted">
                  {successRate === null ? "No data yet" : "Success Rate"}
                </p>
              </div>
            </div>

            <ul className="w-full space-y-3 text-xs">
              {breakdown.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <span className={`h-2 w-2 rounded-full ${item.color}`} />
                    {item.label}
                  </span>
                  <span className="font-medium text-foreground">
                    {stats ? item.count : "—"}{" "}
                    {totalDeliveries > 0 && (
                      <span className="text-muted">
                        ({((item.count / totalDeliveries) * 100).toFixed(1)}%)
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Tables Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Events */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Recent Events
            </h2>
            <Link
              href="/events"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all →
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2.5 font-medium">Event</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 pl-2 font-medium">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(overview?.recentEvents ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted">
                      No events yet. Click Send Test Event to get started.
                    </td>
                  </tr>
                ) : (
                  (overview?.recentEvents ?? []).map((ev) => (
                    <tr key={ev.id}>
                      <td className="max-w-28 py-3 pr-3">
                        <Link
                          href={`/events/${ev.id}`}
                          title={`${ev.type} · ${ev.id}`}
                          className="block hover:underline"
                        >
                          <span className="block truncate text-foreground">
                            {ev.type}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-muted">
                            {ev.id}
                          </span>
                        </Link>
                      </td>
                      <td className="py-3">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="py-3 pl-2 text-muted">
                        {new Date(ev.created_at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Endpoint Health */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Endpoint Health
            </h2>
            <Link
              href="/endpoints"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all →
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2.5 font-medium">Endpoint</th>
                  <th className="pb-2.5 font-medium">Success Rate</th>
                  <th className="pb-2.5 font-medium text-right">
                    Last Delivery
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(overview?.endpointHealth ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted">
                      No endpoints yet.
                    </td>
                  </tr>
                ) : (
                  (overview?.endpointHealth ?? []).map((ep) => {
                    const rate =
                      ep.total_deliveries > 0
                        ? (ep.succeeded_deliveries / ep.total_deliveries) * 100
                        : null;
                    return (
                      <tr key={ep.id}>
                        <td className="min-w-32 break-all py-3.5 pr-3 font-medium text-foreground">
                          <Link
                            href={`/endpoints/${ep.id}`}
                            className="hover:underline"
                          >
                            {ep.url}
                          </Link>
                        </td>
                        <td className="py-3.5">
                          {rate === null ? (
                            <span className="text-muted">No data yet</span>
                          ) : (
                            <div className="flex items-center gap-3">
                              <span className="w-12 text-foreground">
                                {rate.toFixed(1)}%
                              </span>
                              <div className="hidden h-2 w-12 overflow-hidden rounded-full bg-surface-muted xl:block">
                                <div
                                  className={`h-full rounded-full ${HEALTH_BAR_COLOR(rate)}`}
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 text-right text-muted">
                          {ep.last_delivery_at
                            ? new Date(ep.last_delivery_at).toLocaleString([], {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })
                            : "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

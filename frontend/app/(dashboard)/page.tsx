"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RetryIcon, ZapIcon } from "@/assets/svgExport";
import OnboardingDashboard from "@/components/features/OnboardingDashboard";
import CreateWorkspaceModal from "@/components/features/CreateWorkspaceModal";
import { getProjectOverview, listProjects } from "@/services/projectServices";

const STATS = [
  {
    label: "Events Received",
    value: "12,648",
    delta: "↑ +18.4%",
    deltaColor: "text-emerald-500",
    iconBg: "bg-primary/15 text-primary",
    icon: <ZapIcon className="h-4 w-4" />,
  },
  {
    label: "Delivered",
    value: "12,102",
    delta: "↑ +19.1%",
    deltaColor: "text-emerald-500",
    iconBg: "bg-emerald-500/15 text-emerald-500",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
  },
  {
    label: "Failed",
    value: "342",
    delta: "↓ -12.6%",
    deltaColor: "text-rose-500",
    iconBg: "bg-rose-500/15 text-rose-500",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    ),
  },
  {
    label: "Retrying",
    value: "138",
    iconBg: "bg-sky-500/15 text-sky-500",
    icon: <RetryIcon className="h-4 w-4" />,
  },
  {
    label: "In DLQ",
    value: "66",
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

const RECENT_EVENTS = [
  {
    id: "evt_01HZX8F4K2...",
    type: "order.created",
    status: "Delivered",
    badge: "bg-emerald-500/15 text-emerald-500",
    dot: "bg-emerald-500",
    time: "Dec 25, 2026, 10:24 PM",
  },
  {
    id: "evt_01HZX8F1M9...",
    type: "payment.succeeded",
    status: "Delivered",
    badge: "bg-emerald-500/15 text-emerald-500",
    dot: "bg-emerald-500",
    time: "Dec 25, 2026, 10:23 PM",
  },
  {
    id: "evt_01HZX7YQ8T...",
    type: "user.updated",
    status: "Retrying",
    badge: "bg-sky-500/15 text-sky-500",
    dot: "bg-sky-500",
    time: "Dec 25, 2026, 10:21 PM",
  },
  {
    id: "evt_01HZX7V3PD...",
    type: "order.shipped",
    status: "Delivered",
    badge: "bg-emerald-500/15 text-emerald-500",
    dot: "bg-emerald-500",
    time: "Dec 25, 2026, 10:18 PM",
  },
  {
    id: "evt_01HZX7R9KM...",
    type: "inventory.updated",
    status: "Failed",
    badge: "bg-rose-500/15 text-rose-500",
    dot: "bg-rose-500",
    time: "Dec 25, 2026, 10:17 PM",
  },
];

const ENDPOINT_HEALTH = [
  { name: "Inventory Service", rate: "99.4%", width: "99.4%", last: "2 min ago" },
  { name: "Shipping Service", rate: "95.1%", width: "95.1%", last: "3 min ago" },
  { name: "Payment Service", rate: "96.8%", width: "96.8%", last: "4 min ago" },
  { name: "Notification Service", rate: "92.7%", width: "92.7%", last: "6 min ago" },
];

const BREAKDOWN = [
  { label: "Delivered", count: "12,102", pct: "(95.8%)", color: "bg-emerald-500" },
  { label: "Failed", count: "342", pct: "(2.7%)", color: "bg-rose-500" },
  { label: "Retrying", count: "138", pct: "(1.1%)", color: "bg-sky-500" },
  { label: "DLQ", count: "66", pct: "(0.4%)", color: "bg-amber-500" },
];

type OverviewData = {
  stats: {
    eventsReceived: number;
    delivered: number;
    failed: number;
    retrying: number;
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
};

export default function OverviewPage() {
  const [loading, setLoading] = useState(true);
  const [hasWorkspace, setHasWorkspace] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [volumeTab, setVolumeTab] = useState<"events" | "deliveries">("events");
  const [overview, setOverview] = useState<OverviewData | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const { projects } = await listProjects();
      if (!projects || projects.length === 0) {
        setHasWorkspace(false);
        return;
      }
      setHasWorkspace(true);
      const data = await getProjectOverview(projects[0].id);
      setOverview(data);
    } catch {
      setHasWorkspace(false);
    } finally {
      setLoading(false);
    }
  }, []);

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

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted">
        Loading workspace...
      </div>
    );
  }

  if (!hasWorkspace) {
    return (
      <>
        <OnboardingDashboard onCreateWorkspace={() => setCreateOpen(true)} />
        <CreateWorkspaceModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            loadDashboard();
          }}
        />
      </>
    );
  }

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
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-surface-muted"
          >
            <svg className="h-4 w-4 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
              <line x1="16" x2="16" y1="2" y2="6" />
              <line x1="8" x2="8" y1="2" y2="6" />
              <line x1="3" x2="21" y1="10" y2="10" />
            </svg>
            <span>Last 24 hours</span>
            <svg className="h-3.5 w-3.5 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>Send Test Event</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {STATS.map((stat) => (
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
            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-2xl font-bold tracking-tight text-foreground">
                {stat.value}
              </span>
              {stat.delta && (
                <span className={`text-xs font-medium ${stat.deltaColor}`}>
                  {stat.delta}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Middle Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Event Volume */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Event Volume
            </h2>
            <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setVolumeTab("events")}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  volumeTab === "events"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                Events
              </button>
              <button
                type="button"
                onClick={() => setVolumeTab("deliveries")}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  volumeTab === "deliveries"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                Deliveries
              </button>
            </div>
          </div>

          <div className="mt-6">
            <svg viewBox="0 0 600 180" className="h-44 w-full overflow-visible">
              <defs>
                <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6c47ff" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#6c47ff" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 40, 80, 120, 160].map((y, idx) => (
                <g key={y}>
                  <line
                    x1="40"
                    y1={y + 10}
                    x2="590"
                    y2={y + 10}
                    stroke="currentColor"
                    className="text-border"
                    strokeWidth="1"
                  />
                  <text
                    x="32"
                    y={y + 14}
                    textAnchor="end"
                    className="fill-muted text-[10px]"
                  >
                    {["1,000", "750", "500", "250", "0"][idx]}
                  </text>
                </g>
              ))}
              <path
                d={
                  volumeTab === "events"
                    ? "M40,128 C80,145 110,95 140,95 C175,95 200,128 230,115 C265,100 285,78 315,90 C345,102 365,130 400,108 C430,88 460,120 490,95 C520,70 535,45 560,65 C575,78 585,95 590,100 L590,170 L40,170 Z"
                    : "M40,132 C80,148 110,102 140,102 C175,102 200,132 230,120 C265,106 285,84 315,96 C345,108 365,134 400,112 C430,94 460,124 490,100 C520,76 535,54 560,72 C575,84 585,100 590,105 L590,170 L40,170 Z"
                }
                fill="url(#volumeFill)"
              />
              <path
                d={
                  volumeTab === "events"
                    ? "M40,128 C80,145 110,95 140,95 C175,95 200,128 230,115 C265,100 285,78 315,90 C345,102 365,130 400,108 C430,88 460,120 490,95 C520,70 535,45 560,65 C575,78 585,95 590,100"
                    : "M40,132 C80,148 110,102 140,102 C175,102 200,132 230,120 C265,106 285,84 315,96 C345,108 365,134 400,112 C430,94 460,124 490,100 C520,76 535,54 560,72 C575,84 585,100 590,105"
                }
                fill="none"
                stroke="#6c47ff"
                strokeWidth="2.5"
              />
            </svg>
            <div className="mt-2 flex justify-between pl-10 text-[11px] text-muted">
              {["12 AM", "3 AM", "6 AM", "9 AM", "12 PM", "3 PM", "6 PM", "9 PM"].map(
                (t) => (
                  <span key={t}>{t}</span>
                ),
              )}
            </div>
          </div>
        </div>

        {/* Delivery Success Rate */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery Success Rate
          </h2>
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
                  strokeDashoffset="12.7"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute text-center">
                <p className="text-xl font-bold text-foreground">95.8%</p>
                <p className="text-[11px] text-muted">Success Rate</p>
              </div>
            </div>

            <ul className="w-full space-y-3 text-xs">
              {BREAKDOWN.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <span className={`h-2 w-2 rounded-full ${item.color}`} />
                    {item.label}
                  </span>
                  <span className="font-medium text-foreground">
                    {item.count}{" "}
                    <span className="text-muted">{item.pct}</span>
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
                  <th className="pb-2.5 font-medium">Event ID</th>
                  <th className="pb-2.5 font-medium">Event Type</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Received At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {RECENT_EVENTS.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 font-mono text-foreground">{ev.id}</td>
                    <td className="py-3 text-foreground">{ev.type}</td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${ev.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${ev.dot}`} />
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-3 text-muted">{ev.time}</td>
                  </tr>
                ))}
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
                {ENDPOINT_HEALTH.map((ep) => (
                  <tr key={ep.name}>
                    <td className="py-3.5 font-medium text-foreground">
                      {ep.name}
                    </td>
                    <td className="py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="w-10 text-foreground">{ep.rate}</span>
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: ep.width }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 text-right text-muted">{ep.last}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

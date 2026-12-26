"use client";

import { useEffect, useState } from "react";
import { LinkIcon } from "@/assets/svgExport";
import { listProjectEndpoints, listProjects } from "@/services/projectServices";

type Endpoint = {
  id: string;
  url: string;
  status: "active" | "disabled";
  subscriptions: string[];
  created_at: string;
};

export default function EndpointsPage() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { projects } = await listProjects();
        if (!active || !projects?.length) return;
        const data = await listProjectEndpoints(projects[0].id);
        if (active) setEndpoints(data.endpoints ?? []);
      } catch {
        if (active) setEndpoints([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Endpoints
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage webhook destination URLs and event subscriptions
          </p>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
        >
          <span>+</span>
          <span>Add Endpoint</span>
        </button>
      </div>

      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading endpoints...
          </div>
        ) : endpoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <LinkIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              No endpoints yet
            </h2>
            <p className="mt-1 max-w-sm text-xs text-muted">
              Add an HTTPS endpoint URL to start receiving subscribed webhook
              events.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="px-5 py-3 font-medium">Endpoint URL</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Subscriptions</th>
                  <th className="px-5 py-3 font-medium text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {endpoints.map((ep) => (
                  <tr key={ep.id} className="hover:bg-surface-muted/40">
                    <td className="px-5 py-3.5 font-mono text-foreground">
                      {ep.url}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          ep.status === "active"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            ep.status === "active"
                              ? "bg-emerald-500"
                              : "bg-rose-500"
                          }`}
                        />
                        {ep.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {ep.subscriptions.map((sub) => (
                          <span
                            key={sub}
                            className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-foreground"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-muted">
                      {new Date(ep.created_at).toLocaleDateString()}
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

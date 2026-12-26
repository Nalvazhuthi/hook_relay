"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LinkIcon } from "@/assets/svgExport";
import DeleteEndpointModal from "@/components/features/DeleteEndpointModal";
import EndpointModal, { type Endpoint } from "@/components/features/EndpointModal";
import ErrorNotice from "@/components/ui/ErrorNotice";
import LoadMore from "@/components/ui/LoadMore";
import { useProject } from "@/context/ProjectContext";
import { getErrorMessage } from "@/lib/errors";
import {
  listProjectEndpoints,
  updateProjectEndpoint,
} from "@/services/projectServices";

const actionClass =
  "rounded-lg border border-border px-3 py-1 text-xs font-medium text-foreground transition hover:bg-surface-muted";

export default function EndpointsPage() {
  const { activeProject } = useProject();
  const projectId = activeProject?.id ?? null;
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Endpoint | null>(null);
  const [deleting, setDeleting] = useState<Endpoint | null>(null);

  const loadEndpoints = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      try {
        const data = projectId
          ? await listProjectEndpoints(projectId)
          : { endpoints: [], nextCursor: null };
        if (!isCurrent()) return;
        setEndpoints(data.endpoints);
        setNextCursor(data.nextCursor);
        setError(null);
      } catch (err) {
        if (isCurrent()) setError(getErrorMessage(err, "We couldn't load your endpoints."));
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      await loadEndpoints(() => active);
    })();
    return () => {
      active = false;
    };
  }, [loadEndpoints]);

  const handleLoadMore = async () => {
    if (!projectId || !nextCursor) return;
    setLoadingMore(true);
    try {
      const data = await listProjectEndpoints(projectId, nextCursor);
      setEndpoints((prev) => [...prev, ...data.endpoints]);
      setNextCursor(data.nextCursor);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't load more endpoints."));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleToggle = async (endpoint: Endpoint) => {
    if (!projectId) return;
    setError(null);
    try {
      const { endpoint: updated } = await updateProjectEndpoint(projectId, endpoint.id, {
        status: endpoint.status === "active" ? "disabled" : "active",
      });
      setEndpoints((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't update the endpoint."));
    }
  };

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
          disabled={!projectId}
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110 disabled:opacity-50"
        >
          <span>+</span>
          <span>Add Endpoint</span>
        </button>
      </div>

      <ErrorNotice message={error} />

      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading endpoints...
          </div>
        ) : endpoints.length === 0 && !error ? (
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
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {endpoints.map((endpoint) => (
                  <tr key={endpoint.id} className="hover:bg-surface-muted/40">
                    <td className="break-all px-5 py-3.5 font-mono text-foreground">
                      <Link href={`/endpoints/${endpoint.id}`} className="hover:underline">
                        {endpoint.url}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <EndpointStatus endpoint={endpoint} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {endpoint.subscriptions.length === 0 && (
                          <span className="text-amber-500">None, so it receives no events</span>
                        )}
                        {endpoint.subscriptions.map((type) => (
                          <span
                            key={type}
                            className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-foreground"
                          >
                            {type}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-muted">
                      {endpoint.customer_id ?? "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(endpoint)}
                          className={actionClass}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(endpoint)}
                          className={actionClass}
                        >
                          {endpoint.status === "active" ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(endpoint)}
                          className="rounded-lg border border-rose-500/30 px-3 py-1 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <LoadMore visible={nextCursor !== null} loading={loadingMore} onClick={handleLoadMore} />
      </div>

      {projectId && (creating || editing) && (
        <EndpointModal
          projectId={projectId}
          endpoint={editing ?? undefined}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => loadEndpoints()}
        />
      )}
      {projectId && deleting && (
        <DeleteEndpointModal
          projectId={projectId}
          endpoint={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            loadEndpoints();
          }}
        />
      )}
    </div>
  );
}

function EndpointStatus({ endpoint }: { endpoint: Endpoint }) {
  const { label, badge, dot } =
    endpoint.status === "disabled"
      ? { label: "Disabled", badge: "bg-surface-muted text-muted", dot: "bg-muted" }
      : endpoint.failing_since
        ? { label: "Failing", badge: "bg-rose-500/15 text-rose-500", dot: "bg-rose-500" }
        : { label: "Active", badge: "bg-emerald-500/15 text-emerald-500", dot: "bg-emerald-500" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { KeyIcon } from "@/assets/svgExport";
import DeleteEndpointModal from "@/components/features/DeleteEndpointModal";
import EndpointModal, { type Endpoint } from "@/components/features/EndpointModal";
import ReplayFailures from "@/components/features/ReplayFailures";
import ConfirmModal from "@/components/ui/ConfirmModal";
import ErrorNotice from "@/components/ui/ErrorNotice";
import OneTimeSecret from "@/components/ui/OneTimeSecret";
import StatusBadge from "@/components/ui/StatusBadge";
import { useProject } from "@/context/ProjectContext";
import { getErrorMessage } from "@/lib/errors";
import {
  getProjectEndpointDetail,
  rotateProjectEndpointSecret,
  updateProjectEndpoint,
} from "@/services/projectServices";

type DeliveryRow = {
  id: string;
  event_id: string;
  event_type: string;
  status: string;
  attempt_count: number;
  updated_at: string;
};

const actionClass =
  "rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-surface-muted";

export default function EndpointDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeProject, loading: projectLoading } = useProject();
  const projectId = activeProject?.id ?? null;
  const [endpoint, setEndpoint] = useState<Endpoint | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const [failedCount, setFailedCount] = useState(0);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);

  useEffect(() => {
    if (projectLoading) return;
    let active = true;
    (async () => {
      try {
        if (!projectId) {
          if (active) setEndpoint(null);
          return;
        }
        const data = await getProjectEndpointDetail(projectId, id);
        if (active) {
          setEndpoint(data.endpoint);
          setDeliveries(data.deliveries ?? []);
          setFailedCount(data.failedDeliveries);
        }
      } catch {
        if (active) setEndpoint(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, projectId, projectLoading, reload]);

  const handleRotate = async () => {
    if (!projectId || !endpoint) return;
    // True only if the dialog warned that the previous secret stops working.
    const res = await rotateProjectEndpointSecret(
      projectId,
      id,
      endpoint.previous_secret_expires_at !== null,
    );
    setNewSecret(res.signingSecret);
    setConfirmRotate(false);
    setReload((n) => n + 1);
  };

  const handleToggle = async () => {
    if (!projectId || !endpoint) return;
    setError(null);
    try {
      await updateProjectEndpoint(projectId, id, {
        status: endpoint.status === "active" ? "disabled" : "active",
      });
      setReload((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't update the endpoint."));
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-muted">
        Loading endpoint...
      </div>
    );
  }

  if (!endpoint || !projectId) {
    return (
      <div className="p-8 text-center text-sm text-muted">
        Endpoint not found
        {activeProject ? ` in ${activeProject.name}` : ""}.{" "}
        <Link href="/endpoints" className="text-primary hover:underline">
          Back to Endpoints
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/endpoints"
            className="text-xs font-medium text-primary hover:underline"
          >
            ← Back to Endpoints
          </Link>
          <h1 className="mt-2 break-all font-mono text-lg font-bold text-foreground">
            {endpoint.url}
          </h1>
          <p className="mt-1 text-xs text-muted">
            Status: <strong className="text-foreground">{endpoint.status}</strong>{" "}
            · Subscriptions:{" "}
            {endpoint.subscriptions.length > 0
              ? endpoint.subscriptions.join(", ")
              : "None"}
            {endpoint.customer_id && <> · Customer: {endpoint.customer_id}</>}
          </p>
          {endpoint.status === "disabled" && (
            <p className="mt-1 text-xs text-muted">
              New events are held and sent when you enable this endpoint.
            </p>
          )}
          {endpoint.status === "active" && endpoint.failing_since && (
            <p className="mt-1 text-xs text-rose-500">
              Failing since {new Date(endpoint.failing_since).toLocaleString()}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing(true)} className={actionClass}>
          Edit
        </button>
        <button type="button" onClick={handleToggle} className={actionClass}>
          {endpoint.status === "active" ? "Disable" : "Enable"}
        </button>
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="rounded-lg border border-rose-500/30 px-4 py-2 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={() => setConfirmRotate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-surface-muted"
        >
          <KeyIcon className="h-3.5 w-3.5 text-primary" />
          <span>Rotate Signing Secret</span>
        </button>
        </div>
      </div>

      <ErrorNotice message={error} />

      {newSecret && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <OneTimeSecret
            key={newSecret}
            label="New signing secret"
            value={newSecret}
            hint="Webhooks are signed with both the old and new secrets for 24 hours, so you can switch without missing any."
          />
        </div>
      )}

      <ReplayFailures
        projectId={projectId}
        endpointId={id}
        failedCount={failedCount}
        disabled={endpoint.status === "disabled"}
        onReplayed={() => setReload((n) => n + 1)}
      />

      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Recent Deliveries ({deliveries.length})
        </h2>
        {deliveries.length === 0 ? (
          <p className="mt-3 text-xs text-muted">No deliveries yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Event Type</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Attempts</th>
                  <th className="pb-2 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 text-foreground">
                      <Link
                        href={`/events/${d.event_id}`}
                        className="hover:underline"
                      >
                        {d.event_type}
                      </Link>
                    </td>
                    <td className="py-2.5">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="py-2.5 text-muted">{d.attempt_count}</td>
                    <td className="py-2.5 text-right text-muted">
                      {new Date(d.updated_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EndpointModal
          projectId={projectId}
          endpoint={endpoint}
          onClose={() => setEditing(false)}
          onSaved={() => setReload((n) => n + 1)}
        />
      )}
      {confirmRotate && (
        <ConfirmModal
          title="Rotate signing secret?"
          confirmLabel={endpoint.previous_secret_expires_at ? "Rotate anyway" : "Rotate secret"}
          busyLabel="Rotating..."
          errorMessage="We couldn't rotate the secret. Please try again."
          onConfirm={handleRotate}
          onClose={() => setConfirmRotate(false)}
        >
          <p className="text-xs leading-relaxed text-muted">
            {endpoint.previous_secret_expires_at ? (
              <>
                <strong className="text-rose-500">
                  You rotated this secret recently.
                </strong>{" "}
                The previous one works until{" "}
                {new Date(endpoint.previous_secret_expires_at).toLocaleString()}. If you
                rotate again, it stops working right away, and receivers that still use it
                will reject webhooks.
              </>
            ) : (
              "You get a new secret to put in your receiver. The current one keeps working for 24 hours, so you have time to switch."
            )}
          </p>
        </ConfirmModal>
      )}
      {deleting && (
        <DeleteEndpointModal
          projectId={projectId}
          endpoint={endpoint}
          onClose={() => setDeleting(false)}
          onDeleted={() => router.replace("/endpoints")}
        />
      )}
    </div>
  );
}

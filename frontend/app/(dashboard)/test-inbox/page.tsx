"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheckIcon, ZapIcon } from "@/assets/svgExport";
import { useProject } from "@/context/ProjectContext";
import { formatJson } from "@/lib/json";
import {
  createTestInbox,
  deleteTestInbox,
  listInboxRequests,
  listTestInboxes,
} from "@/services/projectServices";

type Inbox = {
  id: string;
  url: string;
  created_at: string;
};

type InboxRequest = {
  id: string;
  method?: string;
  headers: Record<string, string>;
  raw_body?: string;
  payload: unknown;
  signature: string | null;
  signature_valid: boolean;
  received_at: string;
};

const formatPayload = (request: InboxRequest) =>
  formatJson(request.raw_body || JSON.stringify(request.payload));

type InspectorTab = "overview" | "payload" | "headers" | "raw" | "signature";

export default function TestInboxPage() {
  const { activeProject } = useProject();
  const projectId = activeProject?.id ?? null;
  const [inboxes, setInboxes] = useState<Inbox[]>([]);
  const [inboxId, setInboxId] = useState<string | null>(null);
  const inbox = inboxes.find((item) => item.id === inboxId) ?? inboxes[0] ?? null;
  const currentId = inbox?.id ?? null;
  const [requests, setRequests] = useState<InboxRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>("overview");
  const [search, setSearch] = useState("");
  const [sigFilter, setSigFilter] = useState<"all" | "valid" | "invalid">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const loadInboxes = useCallback(async () => {
    setError(null);
    if (!projectId) {
      setInboxes([]);
      setLoading(false);
      return;
    }
    try {
      const data = await listTestInboxes(projectId);
      setInboxes(data.inboxes ?? []);
    } catch {
      setError("Failed to load test inbox. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) {
        await loadInboxes();
      }
    })();
    return () => {
      active = false;
    };
  }, [loadInboxes]);

  // Loads the chosen inbox's requests right away, then keeps them up to date.
  useEffect(() => {
    if (!projectId || !currentId) return;
    let active = true;
    const load = async () => {
      try {
        const data = await listInboxRequests(projectId, currentId);
        const list: InboxRequest[] = data.requests ?? [];
        if (!active) return;
        setRequests(list);
        setSelectedId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? null),
        );
      } catch {
        // Keep showing the earlier requests. The next try may work.
      }
    };
    load();
    const timer = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [projectId, currentId]);

  const showInbox = (id: string | null) => {
    setInboxId(id);
    setRequests([]);
    setSelectedId(null);
  };

  const handleCreate = async () => {
    if (!projectId) return;
    setCreating(true);
    setError(null);
    try {
      const { inbox: created } = await createTestInbox(projectId);
      setInboxes((prev) => [{ ...created, created_at: new Date().toISOString() }, ...prev]);
      showInbox(created.id);
    } catch {
      setError("Failed to create inbox.");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!projectId || !inbox) return;
    if (!window.confirm("Delete this test inbox and all captured requests?")) {
      return;
    }
    try {
      await deleteTestInbox(projectId, inbox.id);
      setInboxes((prev) => prev.filter((item) => item.id !== inbox.id));
      showInbox(null);
    } catch {
      setError("Failed to delete inbox.");
    }
  };

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (sigFilter === "valid" && !r.signature_valid) return false;
      if (sigFilter === "invalid" && r.signature_valid) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const raw = (r.raw_body || JSON.stringify(r.payload)).toLowerCase();
        const wid = (r.headers?.["webhook-id"] || "").toLowerCase();
        return raw.includes(q) || wid.includes(q) || r.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [requests, sigFilter, search]);

  const selectedRequest =
    filteredRequests.find((r) => r.id === selectedId) ??
    filteredRequests[0] ??
    null;

  const validCount = requests.filter((r) => r.signature_valid).length;
  const invalidCount = requests.length - validCount;
  const latestTime = requests[0]?.received_at
    ? new Date(requests[0].received_at).toLocaleTimeString()
    : "—";

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse space-y-6">
        <div className="h-8 w-48 rounded-lg bg-surface-muted" />
        <div className="h-20 rounded-xl border border-border bg-surface" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl border border-border bg-surface" />
          ))}
        </div>
        <div className="h-96 rounded-xl border border-border bg-surface" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Test Inbox
            </h1>
            {inbox && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            Capture incoming webhook requests, inspect payloads, and verify
            HMAC-SHA256 signatures
          </p>
        </div>

        <button
          type="button"
          disabled={creating || !projectId}
          onClick={handleCreate}
          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
        >
          {creating ? "Creating..." : "+ Create Inbox"}
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadInboxes}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Receiver URL Bar */}
      {inbox ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4">
          {inboxes.length > 1 && (
            <label className="w-full text-xs text-muted">
              <span className="mb-1 block">
                Inbox ({inboxes.length} active, newest first)
              </span>
              <select
                value={inbox.id}
                onChange={(e) => showInbox(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground outline-none focus:border-primary sm:w-auto"
              >
                {inboxes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id}, created {new Date(item.created_at).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
              Receiver URL
            </p>
            <code className="mt-1 block truncate font-mono text-sm text-foreground">
              {inbox.url}
            </code>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText("url", inbox.url)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted"
            >
              {copiedKey === "url" ? "Copied!" : "Copy URL"}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
            >
              Delete
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface p-12 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ZapIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-sm font-semibold text-foreground">
            No active test inbox
          </h2>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Click <strong>+ Create Inbox</strong> to generate a temporary
            receiver URL and inspect incoming webhooks live.
          </p>
        </div>
      )}

      {/* Stats */}
      {inbox && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Requests", value: requests.length },
            { label: "Valid Signatures", value: validCount },
            { label: "Invalid / Missing", value: invalidCount },
            { label: "Latest Received", value: latestTime },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <p className="text-xs text-muted">{s.label}</p>
              <p className="mt-2 text-xl font-bold text-foreground">
                {s.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Split-Pane Request Inspector */}
      {inbox && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Request List */}
          <div className="flex flex-col rounded-xl border border-border bg-surface lg:col-span-5">
            <div className="space-y-2 border-b border-border p-3">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search payload or webhook-id..."
                className="w-full rounded-lg border border-border bg-surface-muted/50 px-3 py-1.5 text-xs text-foreground placeholder-muted outline-none focus:border-primary"
              />
              <div className="flex gap-1.5 text-[11px]">
                {(["all", "valid", "invalid"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSigFilter(f)}
                    className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                      sigFilter === f
                        ? "bg-primary text-primary-foreground"
                        : "bg-surface-muted text-muted hover:text-foreground"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[460px] divide-y divide-border overflow-y-auto">
              {filteredRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  {requests.length > 0
                    ? "No requests match your search or filter."
                    : "Waiting for incoming requests..."}
                </div>
              ) : (
                filteredRequests.map((r) => {
                  const isSelected = selectedRequest?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left transition ${
                        isSelected
                          ? "bg-primary/10"
                          : "hover:bg-surface-muted/50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                            {r.method || "POST"}
                          </span>
                          <span className="truncate font-mono text-xs text-foreground">
                            {r.headers?.["webhook-id"] || r.id.slice(0, 14)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          {new Date(r.received_at).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          r.signature_valid
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {r.signature_valid ? "Valid" : "Invalid"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Request Detail */}
          <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-7">
            {!selectedRequest ? (
              <div className="flex h-64 items-center justify-center text-xs text-muted">
                Select a request to inspect its payload, headers, and signature.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex gap-1 text-xs">
                    {(
                      [
                        "overview",
                        "payload",
                        "headers",
                        "raw",
                        "signature",
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                          activeTab === tab
                            ? "bg-primary/15 text-primary"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        {tab === "raw" ? "Raw Body" : tab}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "detail",
                        activeTab === "headers"
                          ? JSON.stringify(selectedRequest.headers, null, 2)
                          : activeTab === "raw"
                            ? selectedRequest.raw_body || ""
                            : formatPayload(selectedRequest),
                      )
                    }
                    className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted hover:bg-surface-muted hover:text-foreground"
                  >
                    {copiedKey === "detail" ? "Copied!" : "Copy"}
                  </button>
                </div>

                {activeTab === "overview" && (
                  <dl className="space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-muted">Method</dt>
                      <dd className="font-mono text-foreground">
                        {selectedRequest.method || "POST"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">Received At</dt>
                      <dd className="text-foreground">
                        {new Date(selectedRequest.received_at).toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">Webhook ID</dt>
                      <dd className="font-mono text-foreground">
                        {selectedRequest.headers?.["webhook-id"] || "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">Signature</dt>
                      <dd
                        className={
                          selectedRequest.signature_valid
                            ? "font-medium text-emerald-500"
                            : "font-medium text-rose-500"
                        }
                      >
                        {selectedRequest.signature_valid
                          ? "Verified (HMAC-SHA256)"
                          : "Invalid / Missing"}
                      </dd>
                    </div>
                  </dl>
                )}

                {activeTab === "payload" && (
                  <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
                    {formatPayload(selectedRequest)}
                  </pre>
                )}

                {activeTab === "headers" && (
                  <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
                    {JSON.stringify(selectedRequest.headers, null, 2)}
                  </pre>
                )}

                {activeTab === "raw" && (
                  <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
                    {selectedRequest.raw_body ||
                      JSON.stringify(selectedRequest.payload)}
                  </pre>
                )}

                {activeTab === "signature" && (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center gap-2">
                      <ShieldCheckIcon className="h-4 w-4 text-primary" />
                      <span className="font-semibold text-foreground">
                        {selectedRequest.signature_valid
                          ? "Signature Verified"
                          : "Signature Invalid or Missing"}
                      </span>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-border bg-surface-muted/50 p-3 font-mono text-xs text-foreground">
                      {selectedRequest.signature || "No webhook-signature header"}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { KeyIcon } from "@/assets/svgExport";
import ConfirmModal from "@/components/ui/ConfirmModal";
import ErrorNotice from "@/components/ui/ErrorNotice";
import OneTimeSecret from "@/components/ui/OneTimeSecret";
import { useProject } from "@/context/ProjectContext";
import { getErrorMessage } from "@/lib/errors";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from "@/services/projectServices";

type ApiKeyItem = {
  id: string;
  name: string;
  prefix: string;
  revoked_at: string | null;
  created_at: string;
};

export default function ApiKeysPage() {
  const { activeProject } = useProject();
  const projectId = activeProject?.id ?? null;
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiKeyItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!projectId) {
        if (active) {
          setKeys([]);
          setLoading(false);
        }
        return;
      }
      try {
        const data = await listApiKeys(projectId);
        if (active) {
          setKeys(data.apiKeys ?? []);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setKeys([]);
          setError(
            getErrorMessage(err, "We couldn't load your API keys. Reload the page to try again."),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setCreating(true);
    setError(null);
    try {
      const res = await createApiKey(
        projectId,
        newKeyName.trim() || "New API Key",
      );
      setCreatedRawKey(res.apiKey);
      setNewKeyName("");
      const data = await listApiKeys(projectId);
      setKeys(data.apiKeys ?? []);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't create the key. Please try again."));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (keyId: string) => {
    if (!projectId) return;
    await revokeApiKey(projectId, keyId);
    setKeys((prev) =>
      prev.map((k) =>
        k.id === keyId ? { ...k, revoked_at: new Date().toISOString() } : k,
      ),
    );
    setRevoking(null);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          API Keys
        </h1>
        <p className="mt-1 text-sm text-muted">
          Your app uses these keys to send events to this workspace and manage its endpoints
        </p>
      </div>

      {/* Create Key Form */}
      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={newKeyName}
          onChange={(e) => setNewKeyName(e.target.value)}
          placeholder="Key name (e.g. Production Backend)"
          className="flex-1 rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-xs text-foreground placeholder-muted outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={creating || !projectId}
          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
        >
          {creating ? "Creating..." : "+ Create API Key"}
        </button>
      </form>

      {createdRawKey && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <OneTimeSecret
            key={createdRawKey}
            label="New API key"
            value={createdRawKey}
            hint="Your app uses this key to send events to HookRelay."
          />
        </div>
      )}

      <ErrorNotice message={error} />

      {/* Keys Table */}
      <div className="rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">
            Loading API keys...
          </div>
        ) : keys.length === 0 && error ? (
          <p className="p-8 text-center text-sm text-muted">Your keys couldn&apos;t be loaded.</p>
        ) : keys.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <KeyIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-foreground">
              No API keys yet
            </h2>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Prefix</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((k) => (
                  <tr key={k.id} className="hover:bg-surface-muted/40">
                    <td className="px-5 py-3.5 font-medium text-foreground">
                      {k.name}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-muted">
                      {k.prefix}...
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          k.revoked_at
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {k.revoked_at ? "revoked" : "active"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-muted">
                      {new Date(k.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {!k.revoked_at && (
                        <button
                          type="button"
                          onClick={() => setRevoking(k)}
                          className="rounded-lg border border-rose-500/30 px-3 py-1 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {revoking && (
        <ConfirmModal
          title="Revoke API key?"
          confirmLabel="Revoke key"
          busyLabel="Revoking..."
          errorMessage="We couldn't revoke the key. Please try again."
          onConfirm={() => handleRevoke(revoking.id)}
          onClose={() => setRevoking(null)}
        >
          <p className="break-all text-xs font-medium text-foreground">
            {revoking.name}{" "}
            <span className="font-mono text-muted">{revoking.prefix}...</span>
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Apps that use this key can&apos;t send events any more, starting right away. You
            can&apos;t undo this. Create a new key and switch your apps to it first.
          </p>
        </ConfirmModal>
      )}
    </div>
  );
}

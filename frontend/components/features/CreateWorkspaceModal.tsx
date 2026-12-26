"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import OneTimeSecret from "@/components/ui/OneTimeSecret";
import type { Project } from "@/context/ProjectContext";
import { getErrorMessage } from "@/lib/errors";
import { createApiKey, createProject } from "@/services/projectServices";

type CreateWorkspaceModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (project: Project) => void;
};

export default function CreateWorkspaceModal({
  open,
  onClose,
  onCreated,
}: CreateWorkspaceModalProps) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ project: Project; apiKey: string | null } | null>(null);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    let project: Project;
    try {
      ({ project } = await createProject({ name }));
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't create the workspace. Please try again."));
      setSubmitting(false);
      return;
    }

    // The workspace exists now, so a key failure must not send the user back to retry it.
    try {
      const { apiKey } = await createApiKey(project.id, "Default Key");
      setResult({ project, apiKey });
    } catch {
      setResult({ project, apiKey: null });
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const handleFinish = () => {
      setResult(null);
      setName("");
      onCreated(result.project);
    };
    return (
      <Modal title="Workspace created">
        <div className="space-y-4">
          {result.apiKey ? (
            <OneTimeSecret
              label="API key"
              value={result.apiKey}
              hint="Your app uses this key to send events to HookRelay."
            />
          ) : (
            <p className="text-sm text-muted">
              We couldn&apos;t create an API key. You can create one on the API Keys page.
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleFinish}
              className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110"
            >
              {result.apiKey ? "I've saved it" : "Continue"}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Create workspace" onClose={onClose}>
      <form onSubmit={handleCreate} className="space-y-4">
        <label className="block text-xs font-medium text-foreground">
          Name
          <input
            type="text"
            required
            autoFocus
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Acme production"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-sm font-normal text-foreground outline-none transition focus:border-primary"
          />
          <span className="mt-1.5 block font-normal text-muted">
            Use one workspace for each app or environment. You can rename it later.
          </span>
        </label>
        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground transition hover:bg-surface-muted"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Create workspace"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

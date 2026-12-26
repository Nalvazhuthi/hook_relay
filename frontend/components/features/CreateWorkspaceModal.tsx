"use client";

import { useState } from "react";
import { CloseIcon, ShieldCheckIcon } from "@/assets/svgExport";
import { createApiKey, createProject } from "@/services/projectServices";

type CreateWorkspaceModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
};

const STEPS = ["Details", "Environment", "Security", "Review"];

const ENVIRONMENTS = [
  {
    id: "development",
    label: "Development",
    description: "Local testing and sandboxed webhook deliveries.",
  },
  {
    id: "staging",
    label: "Staging",
    description: "Pre-production verification and QA.",
  },
  {
    id: "production",
    label: "Production",
    description: "Live customer traffic with full retry guarantees.",
  },
] as const;

export default function CreateWorkspaceModal({
  open,
  onClose,
  onCreated,
}: CreateWorkspaceModalProps) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [environments, setEnvironments] = useState<string[]>([
    "development",
    "production",
  ]);
  const [apiKeyAuth, setApiKeyAuth] = useState(true);
  const [hmacSigning, setHmacSigning] = useState(true);
  const [strictTls, setStrictTls] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleNameChange = (value: string) => {
    setName(value);
    setSlug(
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    );
  };

  const toggleEnv = (id: string) => {
    setEnvironments((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const canProceed =
    step === 0
      ? name.trim().length > 0 && slug.trim().length > 0
      : step === 1
        ? environments.length > 0
        : true;

  const handleCreate = async () => {
    setSubmitting(true);
    setError("");
    try {
      const { project } = await createProject({ name, slug });
      if (apiKeyAuth && project?.id) {
        await createApiKey(project.id, "Default Key");
      }
      onCreated();
    } catch {
      setError("Failed to create workspace. Please check your inputs.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Create Workspace
            </h2>
            <p className="text-xs text-muted">
              Step {step + 1} of {STEPS.length}: {STEPS[step]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted transition hover:bg-surface-muted hover:text-foreground"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="flex items-center justify-between border-b border-border px-6 py-3.5">
          {STEPS.map((label, idx) => (
            <div key={label} className="flex flex-1 items-center">
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition ${
                    idx < step
                      ? "bg-primary text-primary-foreground"
                      : idx === step
                        ? "border border-primary bg-primary/15 text-primary"
                        : "border border-border bg-surface-muted text-muted"
                  }`}
                >
                  {idx < step ? "✓" : idx + 1}
                </span>
                <span
                  className={`hidden text-xs font-medium sm:inline ${
                    idx === step ? "text-foreground" : "text-muted"
                  }`}
                >
                  {label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`mx-3 h-px flex-1 ${
                    idx < step ? "bg-primary" : "bg-border"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="p-6">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground">
                  Workspace Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Acme Workspace"
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground">
                  Workspace Slug
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="acme-workspace"
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 font-mono text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground">
                  Description <span className="text-muted">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional short description"
                  className="mt-1.5 w-full resize-none rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                Select the environments to provision for this workspace:
              </p>
              {ENVIRONMENTS.map((env) => {
                const selected = environments.includes(env.id);
                const handleCreate = async () => {
    setSubmitting(true);
    setError("");
    try {
      const { project } = await createProject({ name, slug });
      if (apiKeyAuth && project?.id) {
        await createApiKey(project.id, "Default Key");
      }
      onCreated();
    } catch {
      setError("Failed to create workspace. Please check your inputs.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => toggleEnv(env.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-primary bg-primary/10"
                        : "border-border bg-surface-muted/30 hover:bg-surface-muted/60"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {env.label}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {env.description}
                      </p>
                    </div>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border text-xs font-bold ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-surface"
                      }`}
                    >
                      {selected ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              {[
                {
                  title: "API Key Authentication",
                  description:
                    "Require valid API keys for all event ingestion requests.",
                  checked: apiKeyAuth,
                  onChange: setApiKeyAuth,
                },
                {
                  title: "HMAC-SHA256 Signing",
                  description:
                    "Sign every outgoing webhook payload with a verifiable signature.",
                  checked: hmacSigning,
                  onChange: setHmacSigning,
                },
                {
                  title: "Default Security Settings",
                  description:
                    "Enforce HTTPS-only endpoints and automatic secret rotation.",
                  checked: strictTls,
                  onChange: setStrictTls,
                },
              ].map((item) => (
                <label
                  key={item.title}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface-muted/30 p-4 transition hover:bg-surface-muted/60"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <ShieldCheckIcon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onChange(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 rounded-xl border border-border bg-surface-muted/30 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Workspace Name</span>
                <span className="font-semibold text-foreground">{name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Slug</span>
                <span className="font-mono text-foreground">{slug}</span>
              </div>
              {description && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted">Description</span>
                  <span className="text-right text-foreground">
                    {description}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Environments</span>
                <span className="font-medium capitalize text-foreground">
                  {environments.join(", ")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Security</span>
                <span className="font-medium text-foreground">
                  {[
                    apiKeyAuth && "API Key Auth",
                    hmacSigning && "HMAC Signing",
                    strictTls && "Default Security",
                  ]
                    .filter(Boolean)
                    .join(", ") || "None"}
                </span>
              </div>
            </div>
          )}
          {error && (
            <p className="mt-4 text-xs text-rose-500">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border px-6 py-4">
          <button
            type="button"
            onClick={() => (step === 0 ? onClose() : setStep((s) => s - 1))}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground transition hover:bg-surface-muted"
          >
            {step === 0 ? "Cancel" : "Back"}
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!canProceed}
              onClick={() => setStep((s) => s + 1)}
              className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue →
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreate}
              className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create Workspace"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

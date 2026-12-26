"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import OneTimeSecret from "@/components/ui/OneTimeSecret";
import { getErrorMessage } from "@/lib/errors";
import {
  createProjectEndpoint,
  updateProjectEndpoint,
} from "@/services/projectServices";

export type Endpoint = {
  id: string;
  url: string;
  status: "active" | "disabled";
  previous_secret_expires_at: string | null;
  customer_id: string | null;
  failing_since: string | null;
  subscriptions: string[];
  created_at: string;
};

type EndpointModalProps = {
  projectId: string;
  /** Leave out to create a new endpoint. */
  endpoint?: Endpoint;
  onClose: () => void;
  onSaved: () => void;
};

const inputClass =
  "mt-1.5 w-full rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-sm font-normal text-foreground outline-none focus:border-primary";
const labelClass = "block text-xs font-medium text-foreground";

export default function EndpointModal({
  projectId,
  endpoint,
  onClose,
  onSaved,
}: EndpointModalProps) {
  const [url, setUrl] = useState(endpoint?.url ?? "");
  const [types, setTypes] = useState(endpoint?.subscriptions.join(", ") ?? "order.created");
  const [customerId, setCustomerId] = useState(endpoint?.customer_id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [signingSecret, setSigningSecret] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const data = {
      url,
      subscriptions: types.split(",").map((type) => type.trim()).filter(Boolean),
      customerId: customerId.trim() || null,
    };
    try {
      if (endpoint) {
        await updateProjectEndpoint(projectId, endpoint.id, data);
        onSaved();
        onClose();
      } else {
        const created = await createProjectEndpoint(projectId, data);
        setSigningSecret(created.signingSecret);
        onSaved();
      }
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't save the endpoint. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  if (signingSecret) {
    return (
      <Modal title="Save your signing secret">
        <div className="space-y-4">
          <OneTimeSecret
            label="Signing secret"
            value={signingSecret}
            hint="Your server uses this to verify that webhooks came from HookRelay."
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              I&apos;ve saved it
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={endpoint ? "Edit endpoint" : "Add endpoint"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className={labelClass}>
          Endpoint URL
          <input
            type="url"
            required
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com/webhooks"
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Event types, separated by commas
          <input
            type="text"
            required
            value={types}
            onChange={(e) => setTypes(e.target.value)}
            placeholder="order.created, payment.succeeded"
            className={inputClass}
          />
          <span className="mt-1.5 block font-normal text-muted">
            The endpoint only receives these types. They must match your events exactly.
          </span>
        </label>
        <label className={labelClass}>
          Customer ID <span className="font-normal text-muted">(optional)</span>
          <input
            type="text"
            maxLength={255}
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            placeholder="cus_123"
            className={inputClass}
          />
          <span className="mt-1.5 block font-normal text-muted">
            If set, this endpoint only receives events sent with the same customer ID.
          </span>
        </label>
        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {saving ? "Saving..." : endpoint ? "Save changes" : "Create endpoint"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

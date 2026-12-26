"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { getErrorMessage } from "@/lib/errors";
import { replaceToken } from "@/lib/session";
import {
  changeEmail,
  changePassword,
  deleteAccount,
  updateName,
} from "@/services/authServices";

type Field = {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  initial?: string;
  minLength?: number;
};

type AccountFormProps = {
  title: string;
  description?: string;
  fields: Field[];
  submitLabel: string;
  danger?: boolean;
  onSubmit: (values: Record<string, string>) => Promise<void>;
  onClose: () => void;
};

function AccountForm({ title, description, fields, submitLabel, danger, onSubmit, onClose }: AccountFormProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.initial ?? ""])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (err) {
      setError(getErrorMessage(err, "That didn't work. Please try again."));
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {description && <p className="text-xs leading-relaxed text-muted">{description}</p>}
        {fields.map((field, index) => (
          <label key={field.name} className="block text-xs font-medium text-foreground">
            {field.label}
            <input
              type={field.type}
              required
              autoFocus={index === 0}
              autoComplete={field.autoComplete}
              minLength={field.minLength}
              value={values[field.name]}
              onChange={(e) => setValues({ ...values, [field.name]: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2 text-sm font-normal text-foreground outline-none focus:border-primary"
            />
          </label>
        ))}
        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`rounded-lg px-4 py-2 text-xs font-semibold hover:brightness-110 disabled:opacity-50 ${
              danger ? "bg-rose-600 text-white" : "bg-primary text-primary-foreground"
            }`}
          >
            {busy ? "Saving..." : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type AccountSettingsProps = {
  user: { name: string; email: string };
  /** Called after a change, with a message to show. */
  onChanged: (message: string) => void;
  onDeleted: () => void;
};

const CURRENT_PASSWORD: Omit<Field, "name"> = {
  label: "Current password",
  type: "password",
  autoComplete: "current-password",
};

export default function AccountSettings({ user, onChanged, onDeleted }: AccountSettingsProps) {
  const [open, setOpen] = useState<"name" | "email" | "password" | "delete" | null>(null);
  const close = () => setOpen(null);
  const finish = (message: string) => {
    close();
    onChanged(message);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(["name", "email", "password"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setOpen(item)}
            className="rounded-lg border border-border px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted"
          >
            Change {item}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOpen("delete")}
          className="rounded-lg border border-rose-500/30 px-3.5 py-1.5 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
        >
          Delete account
        </button>
      </div>

      {open === "name" && (
        <AccountForm
          title="Change name"
          fields={[{ name: "name", label: "Name", type: "text", autoComplete: "name", initial: user.name }]}
          submitLabel="Save"
          onSubmit={async ({ name }) => {
            await updateName(name);
            finish("Name changed.");
          }}
          onClose={close}
        />
      )}
      {open === "email" && (
        <AccountForm
          title="Change email address"
          description={`You sign in with ${user.email} now. We'll email a link to the new address to confirm it.`}
          fields={[
            { name: "email", label: "New email address", type: "email", autoComplete: "email" },
            { name: "password", ...CURRENT_PASSWORD },
          ]}
          submitLabel="Change email"
          onSubmit={async ({ email, password }) => {
            await changeEmail(email, password);
            finish("Email address changed. Sign in with the new one from now on.");
          }}
          onClose={close}
        />
      )}
      {open === "password" && (
        <AccountForm
          title="Change password"
          description="This signs you out on every other device."
          fields={[
            { name: "current", ...CURRENT_PASSWORD },
            {
              name: "next",
              label: "New password, at least 8 characters",
              type: "password",
              autoComplete: "new-password",
              minLength: 8,
            },
          ]}
          submitLabel="Change password"
          onSubmit={async ({ current, next }) => {
            const { token } = await changePassword(current, next);
            replaceToken(token);
            finish("Password changed. Other devices are signed out.");
          }}
          onClose={close}
        />
      )}
      {open === "delete" && (
        <AccountForm
          title="Delete account?"
          description="This deletes your account and all your workspaces, with their endpoints, API keys and events. Apps that use your keys stop working right away. You can't undo this."
          fields={[{ name: "password", ...CURRENT_PASSWORD }]}
          submitLabel="Delete account"
          danger
          onSubmit={async ({ password }) => {
            await deleteAccount(password);
            onDeleted();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

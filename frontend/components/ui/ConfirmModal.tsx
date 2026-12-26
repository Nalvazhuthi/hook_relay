"use client";

import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { getErrorMessage } from "@/lib/errors";

type ConfirmModalProps = {
  title: string;
  confirmLabel: string;
  busyLabel: string;
  errorMessage: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  children: React.ReactNode;
};

/** Asks before something that can't be undone. The caller closes it once it is done. */
export default function ConfirmModal({
  title,
  confirmLabel,
  busyLabel,
  errorMessage,
  onConfirm,
  onClose,
  children,
}: ConfirmModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleConfirm = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (err) {
      setError(getErrorMessage(err, errorMessage));
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      {children}
      {error && <p role="alert" className="mt-3 text-xs text-rose-500">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleConfirm}
          className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Endpoint } from "@/components/features/EndpointModal";
import LoadMore from "@/components/ui/LoadMore";
import Modal from "@/components/ui/Modal";
import { getErrorMessage } from "@/lib/errors";
import { listProjectEndpoints, sendProjectTestEvent } from "@/services/projectServices";

type TestEventModalProps = {
  projectId: string;
  onClose: () => void;
  onSent: () => void;
};

const SUBSCRIBED = "";

export default function TestEventModal({ projectId, onClose, onSent }: TestEventModalProps) {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [target, setTarget] = useState(SUBSCRIBED);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ eventId: string; deliveriesCreated: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listProjectEndpoints(projectId)
      .then((data) => {
        if (!active) return;
        setEndpoints(data.endpoints);
        setCursor(data.nextCursor);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "We couldn't load your endpoints."));
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleLoadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const data = await listProjectEndpoints(projectId, cursor);
      setEndpoints((prev) => [...prev, ...data.endpoints]);
      setCursor(data.nextCursor);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't load more endpoints."));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      setSent(await sendProjectTestEvent(projectId, target || undefined));
      onSent();
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't send a test event."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal title="Send a test event" onClose={onClose}>
      {sent ? (
        <div role="status" className="space-y-4 text-xs text-foreground">
          <p>
            {sent.deliveriesCreated === 0
              ? "Nobody received it, because no active endpoint is subscribed to test.event. Create a Test Inbox, or choose an endpoint."
              : `Sent to ${sent.deliveriesCreated} ${sent.deliveriesCreated === 1 ? "endpoint" : "endpoints"}.`}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSent(null)}
              className="rounded-lg border border-border px-4 py-2 font-medium hover:bg-surface-muted"
            >
              Send another
            </button>
            <Link
              href={`/events/${sent.eventId}`}
              className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:brightness-110"
            >
              View event
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSend}>
          <label className="text-xs text-muted">
            <span className="mb-1 block">Send to</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
            >
              <option value={SUBSCRIBED}>Endpoints subscribed to test.event</option>
              {endpoints
                .filter((endpoint) => endpoint.status === "active")
                .map((endpoint) => (
                  <option key={endpoint.id} value={endpoint.id}>
                    {endpoint.url}
                    {endpoint.customer_id ? ` (customer ${endpoint.customer_id})` : ""}
                  </option>
                ))}
            </select>
          </label>
          <p className="mt-2 text-xs text-muted">
            {target
              ? "This endpoint receives a real test.event webhook, even if it isn't subscribed."
              : "Endpoints that belong to a customer are left out."}
          </p>
          <LoadMore visible={cursor !== null} loading={loadingMore} onClick={handleLoadMore} />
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
              type="submit"
              disabled={sending}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send test event"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

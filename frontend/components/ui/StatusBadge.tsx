type StatusStyle = { label: string; badge: string; dot: string; hint?: string };

const SUCCESS = { badge: "bg-emerald-500/15 text-emerald-500", dot: "bg-emerald-500" };
const WAITING = { badge: "bg-sky-500/15 text-sky-500", dot: "bg-sky-500" };
const WARNING = { badge: "bg-amber-500/15 text-amber-500", dot: "bg-amber-500" };
const FAILURE = { badge: "bg-rose-500/15 text-rose-500", dot: "bg-rose-500" };
const NEUTRAL = { badge: "bg-surface-muted text-muted", dot: "bg-muted" };

const STATUS: Record<string, StatusStyle> = {
  succeeded: { label: "Succeeded", ...SUCCESS },
  pending: { label: "Pending", ...WAITING, hint: "Waiting for the first attempt." },
  retrying: {
    label: "Retrying",
    ...WAITING,
    hint: "The last attempt failed. HookRelay tries again automatically.",
  },
  processing: { label: "Processing", ...WAITING },
  paused: {
    label: "Paused",
    ...WARNING,
    hint: "The endpoint is disabled. Delivery resumes when you enable it.",
  },
  dead: { label: "Dead", ...FAILURE },
  canceled: {
    label: "Canceled",
    ...NEUTRAL,
    hint: "The endpoint was deleted before this was sent.",
  },
  no_subscribers: {
    label: "No subscribers",
    ...NEUTRAL,
    hint: "No endpoint was subscribed to this event type, so nothing was sent.",
  },
};

export default function StatusBadge({ status }: { status: string }) {
  const style = STATUS[status] ?? { label: status, ...NEUTRAL };
  return (
    <span
      title={style.hint}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

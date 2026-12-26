type LoadMoreProps = { visible: boolean; loading: boolean; onClick: () => void };

export default function LoadMore({ visible, loading, onClick }: LoadMoreProps) {
  if (!visible) return null;
  return (
    <div className="border-t border-border p-3 text-center">
      <button
        type="button"
        disabled={loading}
        onClick={onClick}
        className="rounded-lg border border-border px-4 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-50"
      >
        {loading ? "Loading..." : "Load more"}
      </button>
    </div>
  );
}

"use client";

import { useStored } from "./useStored";

export type ChecklistItem = { id: string; title: string; text: React.ReactNode };

/** Remembers in this browser what is ticked. */
export default function Checklist({ name, items }: { name: string; items: ChecklistItem[] }) {
  const [saved, save] = useStored(`hookrelay_docs_${name}`);
  const done = new Set((saved ?? "").split(",").filter(Boolean));
  const count = items.filter((item) => done.has(item.id)).length;

  const toggle = (id: string) => {
    const next = new Set(done);
    if (!next.delete(id)) next.add(id);
    save([...next].join(","));
  };

  return (
    <div className="rounded-xl border border-border bg-surface">
      <p role="status" className="border-b border-border px-5 py-3 text-xs text-muted">
        {count} of {items.length} done. Your ticks are saved in this browser.
      </p>
      <div className="divide-y divide-border">
        {items.map((item) => (
          <div key={item.id} className="flex gap-3 px-5 py-4">
            <input
              id={`check-${item.id}`}
              type="checkbox"
              checked={done.has(item.id)}
              onChange={() => toggle(item.id)}
              className="mt-1.5 h-4 w-4 shrink-0 accent-primary"
            />
            <div>
              <label htmlFor={`check-${item.id}`} className="font-semibold text-foreground">
                {item.title}
              </label>
              <p className="text-sm leading-6">{item.text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

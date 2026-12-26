// Building blocks for guide pages.

const TONES = {
  note: { label: "Good to know", box: "border-sky-500/40 bg-sky-500/8" },
  tip: { label: "Tip", box: "border-emerald-500/40 bg-emerald-500/8" },
  warning: { label: "Important", box: "border-amber-500/50 bg-amber-500/8" },
};

export function Callout({
  tone = "note",
  title,
  children,
}: {
  tone?: keyof typeof TONES;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border px-5 py-4 text-sm leading-6 ${TONES[tone].box}`}>
      <strong className="block text-foreground">{title ?? TONES[tone].label}</strong>
      <div className="mt-1 space-y-2">{children}</div>
    </div>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full text-left text-sm leading-6">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            {head.map((title) => (
              <th key={title} className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td
                  key={column}
                  className={`px-4 py-3 align-top ${column === 0 ? "text-foreground" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Boxes joined by arrows. They stack on phones. */
export function Flow({ steps }: { steps: Array<{ title: string; text: string }> }) {
  return (
    <div className="flex flex-col items-stretch gap-2 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center">
      {steps.map((step, index) => (
        <div key={step.title} className="contents">
          {index > 0 && (
            <span aria-hidden className="rotate-90 self-center text-primary sm:rotate-0">
              →
            </span>
          )}
          <div className="flex-1 rounded-lg border border-border bg-surface-muted/60 px-3 py-3 text-center">
            <p className="text-sm font-semibold text-foreground">{step.title}</p>
            <p className="mt-0.5 text-xs leading-5 text-muted">{step.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Numbered steps, for things that happen in order. */
export function Steps({ steps }: { steps: Array<{ title: string; body: React.ReactNode }> }) {
  return (
    <div className="space-y-6">
      {steps.map((step, index) => (
        <div key={step.title} className="flex gap-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-3">
            <h3>{step.title}</h3>
            <div className="space-y-3">{step.body}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

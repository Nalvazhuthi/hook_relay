"use client";

import { useState } from "react";
import { useStored } from "./useStored";

function CodeBlock({ header, code }: { header: React.ReactNode; code: string }) {
  const [state, setState] = useState<"Copy" | "Copied" | "Couldn't copy">("Copy");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setState("Copied");
    } catch {
      setState("Couldn't copy");
    }
    setTimeout(() => setState("Copy"), 1500);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-4 py-2 text-xs text-muted">
        {header}
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 font-medium transition hover:text-foreground"
        >
          <span aria-live="polite">{state}</span>
        </button>
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-foreground"
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** One sample. The title says what it is: a file name, "Terminal" or "Response". */
export function Code({ title, code }: { title: string; code: string }) {
  return <CodeBlock header={<span className="font-mono">{title}</span>} code={code} />;
}

/** The same sample in several languages. The choice applies to every sample in the guide. */
export function CodeTabs({ samples }: { samples: Record<string, string> }) {
  const [saved, save] = useStored("hookrelay_docs_language");
  const languages = Object.keys(samples);
  const language = saved && languages.includes(saved) ? saved : languages[0];
  return (
    <CodeBlock
      code={samples[language]}
      header={
        <div role="group" aria-label="Language" className="flex gap-1">
          {languages.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === language}
              onClick={() => save(item)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                item === language ? "bg-primary/15 text-primary" : "hover:text-foreground"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      }
    />
  );
}
